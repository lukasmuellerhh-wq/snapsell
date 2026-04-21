import { chromium, Page } from 'playwright'
import * as path from 'path'
import * as fs from 'fs'
import * as os from 'os'
import { VintedItemData, Credentials } from '../types'
import { takeScreenshot } from './createListing'

export interface VintedBotResult {
  listingUrl: string
  screenshotPaths: string[]
}

const VINTED_URL = 'https://www.vinted.de'

// ─── Condition mapping ────────────────────────────────────────────────────────

const CONDITION_MAP: Record<string, string> = {
  'new':      'Neu mit Etikett',
  'like-new': 'Neu ohne Etikett',
  'good':     'Sehr gut',
  'fair':     'Gut',
  'poor':     'Befriedigend',
}

// ─── Main entry point ─────────────────────────────────────────────────────────

export async function runVintedPublishBot(
  item: VintedItemData,
  credentials: Credentials,
  shippingMethod: string,
  jobId: string,
): Promise<VintedBotResult> {
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  })
  const page = await context.newPage()
  const screenshotPaths: string[] = []

  const screenshot = async (label: string) => {
    const p = await takeScreenshot(page, label, jobId)
    if (p) screenshotPaths.push(p)
  }

  // Continuously dismiss cookie consent banner
  const bannerPoller = setInterval(() => {
    dismissVintedCookieBanner(page).catch(() => {})
  }, 800)

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vinted-photos-'))
  const localPhotoPaths: string[] = []

  try {
    // Download photos (max 20)
    if (item.photoUrls && item.photoUrls.length > 0) {
      console.log(`[vinted-bot] downloading ${item.photoUrls.length} photo(s)`)
      for (let i = 0; i < Math.min(item.photoUrls.length, 20); i++) {
        const photoPath = await downloadVintedPhoto(item.photoUrls[i], tempDir, i)
        if (photoPath) localPhotoPaths.push(photoPath)
      }
    }

    // Step 1: Navigate and log in
    await loginVinted(page, credentials.email, credentials.password)
    await screenshot('after-login')

    // Step 2: Create the listing
    const listingUrl = await createVintedListing(page, item, localPhotoPaths, shippingMethod, screenshot)

    return { listingUrl, screenshotPaths }
  } catch (err) {
    await screenshot('error')
    throw err
  } finally {
    clearInterval(bannerPoller)
    await browser.close()
    fs.rmSync(tempDir, { recursive: true, force: true })
  }
}

// ─── Cookie banner ────────────────────────────────────────────────────────────

async function dismissVintedCookieBanner(page: Page): Promise<void> {
  try {
    const acceptBtn = page.getByRole('button', { name: /Alle akzeptieren|Akzeptieren|Accept all/i }).first()
    if (await acceptBtn.isVisible({ timeout: 2_000 })) {
      await acceptBtn.click()
      console.log('[vinted-bot] dismissed cookie banner')
    }
  } catch { /* ignore */ }
}

// ─── Login ────────────────────────────────────────────────────────────────────

async function loginVinted(page: Page, email: string, password: string): Promise<void> {
  console.log('[vinted-bot] navigating to vinted.de')
  await page.goto(VINTED_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 })
  await dismissVintedCookieBanner(page)

  console.log('[vinted-bot] clicking login button')

  // Vinted: top-right "Einloggen" link or button
  const loginBtn = page.getByRole('button', { name: /Einloggen|Login/i }).first()
  const loginLink = page.getByRole('link', { name: /Einloggen|Login/i }).first()

  if (await loginBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await loginBtn.click()
  } else if (await loginLink.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await loginLink.click()
  } else {
    await page.goto(`${VINTED_URL}/login`, { waitUntil: 'domcontentloaded', timeout: 30_000 })
  }

  // Fill email/username and password
  await page.getByRole('textbox', { name: /E-Mail|E-mail|Username|Benutzername/i }).first()
    .waitFor({ state: 'visible', timeout: 15_000 })
  await page.getByRole('textbox', { name: /E-Mail|E-mail|Username|Benutzername/i }).first().fill(email)
  await page.getByRole('textbox', { name: /Passwort|Password/i }).first().fill(password)
  await page.getByRole('button', { name: /Einloggen|Anmelden|Login|Weiter/i }).first().click()

  // Wait until redirected away from login page
  await page.waitForURL(
    (url) => !url.href.includes('/login') && !url.href.includes('/authenticate'),
    { timeout: 20_000 }
  ).catch(() => {
    throw new Error('Vinted Login fehlgeschlagen — bitte E-Mail und Passwort prüfen')
  })

  console.log('[vinted-bot] logged in as', email)
}

// ─── Create listing ───────────────────────────────────────────────────────────

type Screenshot = (label: string) => Promise<void>

async function createVintedListing(
  page: Page,
  item: VintedItemData,
  localPhotoPaths: string[],
  shippingMethod: string,
  screenshot: Screenshot,
): Promise<string> {
  console.log('[vinted-bot] starting listing creation')

  // Navigate to sell page
  const sellBtn = page.getByRole('button', { name: /Verkaufen|Sell/i }).first()
  const sellLink = page.getByRole('link', { name: /Verkaufen|Sell/i }).first()

  if (await sellBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await sellBtn.click()
  } else if (await sellLink.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await sellLink.click()
  } else {
    await page.goto(`${VINTED_URL}/items/new`, { waitUntil: 'domcontentloaded', timeout: 30_000 })
  }

  await page.waitForLoadState('domcontentloaded', { timeout: 15_000 })
  await dismissVintedCookieBanner(page)
  await screenshot('sell-page')

  // Upload photos first (Vinted shows photo upload at the top of the form)
  if (localPhotoPaths.length > 0) {
    await uploadVintedPhotos(page, localPhotoPaths)
    await screenshot('after-photo-upload')
  }

  // Title
  const titleField = page.getByRole('textbox', { name: /Titel|Title/i }).first()
  if (await titleField.isVisible({ timeout: 10_000 }).catch(() => false)) {
    await titleField.fill(item.title)
    console.log('[vinted-bot] title filled')
  } else {
    // Try placeholder-based selector
    const altTitle = page.locator('input[placeholder*="Titel"], input[placeholder*="Title"]').first()
    if (await altTitle.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await altTitle.fill(item.title)
    }
  }
  await screenshot('after-title')

  // Description
  const descField = page.getByRole('textbox', { name: /Beschreibung|Description/i }).first()
  if (await descField.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await descField.fill(item.description)
    console.log('[vinted-bot] description filled')
  } else {
    const altDesc = page.locator('textarea[placeholder*="Beschreibung"], textarea[placeholder*="Description"]').first()
    if (await altDesc.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await altDesc.fill(item.description)
    }
  }

  // Category selection
  await selectVintedCategory(page, item.category)
  await screenshot('after-category')

  // Brand
  await setVintedBrand(page, item.brand)
  await screenshot('after-brand')

  // Size
  if (item.size) {
    await setVintedSize(page, item.size)
    await screenshot('after-size')
  }

  // Color
  if (item.color) {
    await setVintedColor(page, item.color)
    await screenshot('after-color')
  }

  // Condition
  await setVintedCondition(page, item.condition)
  await screenshot('after-condition')

  // Price
  await setVintedPrice(page, item.price)
  await screenshot('after-price')

  // Shipping
  await setVintedShipping(page, shippingMethod)
  await screenshot('after-shipping')

  await screenshot('before-submit')

  return await submitVintedListing(page, screenshot)
}

// ─── Photo upload ─────────────────────────────────────────────────────────────

async function uploadVintedPhotos(page: Page, localPhotoPaths: string[]): Promise<void> {
  console.log(`[vinted-bot] uploading ${localPhotoPaths.length} photo(s)`)

  // Vinted uses an input[type="file"] hidden behind a custom button
  const fileInput = page.locator('input[type="file"][accept*="image"]').first()
  if (await fileInput.count().then(n => n > 0).catch(() => false)) {
    await fileInput.setInputFiles(localPhotoPaths)
    console.log('[vinted-bot] photos set via file input')
    await page.waitForTimeout(4_000)
    return
  }

  // Fallback: click upload button to open file chooser
  const uploadBtn = page.locator('button').filter({ hasText: /Foto|Photo|Bild|hochladen/i }).first()
  if (await uploadBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 10_000 }),
      uploadBtn.click(),
    ])
    await chooser.setFiles(localPhotoPaths)
    await page.waitForTimeout(4_000)
    console.log('[vinted-bot] photos set via file chooser')
  } else {
    console.warn('[vinted-bot] photo upload element not found — skipping')
  }
}

// ─── Category ─────────────────────────────────────────────────────────────────

async function selectVintedCategory(page: Page, category?: string): Promise<void> {
  if (!category) return
  console.log(`[vinted-bot] selecting category: ${category}`)

  // Vinted has a hierarchical category picker — click the "Kategorie" field to open it
  const categoryBtn = page.locator('button, [role="button"]').filter({ hasText: /Kategorie/i }).first()
  if (await categoryBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await categoryBtn.click()
    await page.waitForTimeout(1_000)

    // For "Kleidung & Accessoires", navigate to Damenkleidung or Herrenkleidung
    // We default to "Damenkleidung" as the most common use case
    const clothingOption = page.getByText(/Kleidung|Damenkleidung|Herrenkleidung/i).first()
    if (await clothingOption.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await clothingOption.click()
      await page.waitForTimeout(800)
    }

    // Confirm / close category picker
    const confirmBtn = page.getByRole('button', { name: /Bestätigen|OK|Weiter/i }).first()
    if (await confirmBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await confirmBtn.click()
    }
  } else {
    console.warn('[vinted-bot] category picker not found — skipping')
  }
}

// ─── Brand ────────────────────────────────────────────────────────────────────

async function setVintedBrand(page: Page, brand?: string): Promise<void> {
  if (!brand) return
  console.log(`[vinted-bot] setting brand: ${brand}`)

  const brandInput = page.locator('input[placeholder*="Marke"], input[placeholder*="Brand"]').first()
  if (await brandInput.isVisible({ timeout: 5_000 }).catch(() => false)) {
    if (brand === 'No Brand') {
      // Type "No Brand" and try to find it in the dropdown
      await brandInput.fill('No Brand')
    } else {
      await brandInput.fill(brand)
    }
    await page.waitForTimeout(1_000)

    // Select first suggestion from the brand autocomplete dropdown
    const suggestion = page.locator('[class*="suggestion"], [class*="dropdown"] li, [role="option"]').first()
    if (await suggestion.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await suggestion.click()
    } else {
      // If no suggestion appeared, press Enter to confirm
      await brandInput.press('Enter')
    }
  } else {
    // Try button-based brand picker
    const brandBtn = page.locator('button, [role="button"]').filter({ hasText: /Marke|Brand/i }).first()
    if (await brandBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await brandBtn.click()
      await page.waitForTimeout(500)
      const noBrandOption = page.getByText(/No Brand|Keine Marke/i).first()
      if (brand === 'No Brand' && await noBrandOption.isVisible({ timeout: 3_000 }).catch(() => false)) {
        await noBrandOption.click()
      }
    }
  }
}

// ─── Size ─────────────────────────────────────────────────────────────────────

async function setVintedSize(page: Page, size: string): Promise<void> {
  console.log(`[vinted-bot] setting size: ${size}`)

  const sizeBtn = page.locator('button, [role="button"]').filter({ hasText: /Größe|Size/i }).first()
  if (await sizeBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await sizeBtn.click()
    await page.waitForTimeout(500)

    // Try clicking the size option
    const sizeOption = page.getByText(size, { exact: true }).first()
    if (await sizeOption.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await sizeOption.click()
    }

    const confirmBtn = page.getByRole('button', { name: /Bestätigen|OK/i }).first()
    if (await confirmBtn.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await confirmBtn.click()
    }
  } else {
    // Try select element
    const sizeSelect = page.locator('select').filter({ hasText: /Größe|Size/i }).first()
    if (await sizeSelect.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await sizeSelect.selectOption({ label: size })
    }
  }
}

// ─── Color ────────────────────────────────────────────────────────────────────

async function setVintedColor(page: Page, color: string): Promise<void> {
  console.log(`[vinted-bot] setting color: ${color}`)

  const colorBtn = page.locator('button, [role="button"]').filter({ hasText: /Farbe|Colour|Color/i }).first()
  if (await colorBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await colorBtn.click()
    await page.waitForTimeout(500)

    const colorOption = page.getByText(color, { exact: false }).first()
    if (await colorOption.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await colorOption.click()
    }

    const confirmBtn = page.getByRole('button', { name: /Bestätigen|OK/i }).first()
    if (await confirmBtn.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await confirmBtn.click()
    }
  }
}

// ─── Condition ────────────────────────────────────────────────────────────────

async function setVintedCondition(page: Page, condition?: string): Promise<void> {
  const conditionLabel = CONDITION_MAP[condition ?? 'good'] ?? 'Gut'
  console.log(`[vinted-bot] setting condition: ${conditionLabel}`)

  const conditionBtn = page.locator('button, [role="button"]').filter({ hasText: /Zustand|Condition/i }).first()
  if (await conditionBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await conditionBtn.click()
    await page.waitForTimeout(500)

    const option = page.getByText(conditionLabel, { exact: false }).first()
    if (await option.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await option.click()
    }

    const confirmBtn = page.getByRole('button', { name: /Bestätigen|OK/i }).first()
    if (await confirmBtn.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await confirmBtn.click()
    }
  } else {
    // Try radio buttons
    const conditionRadio = page.locator(`input[type="radio"]`).filter({ hasText: conditionLabel })
    if (await conditionRadio.count().then(n => n > 0).catch(() => false)) {
      await conditionRadio.first().click()
    }
  }
}

// ─── Price ────────────────────────────────────────────────────────────────────

async function setVintedPrice(page: Page, price: number): Promise<void> {
  console.log(`[vinted-bot] setting price: ${price}`)

  const priceInput = page.getByRole('textbox', { name: /Preis|Price/i }).first()
  if (await priceInput.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await priceInput.clear()
    await priceInput.fill(String(Math.round(price)))
  } else {
    const altInput = page.locator('input[placeholder*="Preis"], input[placeholder*="Price"], input[type="number"]').first()
    if (await altInput.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await altInput.fill(String(Math.round(price)))
    }
  }
}

// ─── Shipping ─────────────────────────────────────────────────────────────────

async function setVintedShipping(page: Page, shippingMethod: string): Promise<void> {
  console.log(`[vinted-bot] setting shipping: ${shippingMethod}`)

  // Vinted shows a list of shipping providers as checkboxes or toggle buttons
  const carriers: Record<string, string[]> = {
    hermes:  ['Hermes'],
    dhl:     ['DHL'],
    dpd:     ['DPD'],
    gls:     ['GLS'],
  }

  const labels = carriers[shippingMethod.toLowerCase()] ?? [shippingMethod]

  for (const label of labels) {
    try {
      const option = page.locator('label, button, [role="checkbox"]').filter({ hasText: new RegExp(label, 'i') }).first()
      if (await option.isVisible({ timeout: 3_000 }).catch(() => false)) {
        await option.click()
        console.log(`[vinted-bot] selected shipping: ${label}`)
        break
      }
    } catch { /* continue */ }
  }
}

// ─── Submit ───────────────────────────────────────────────────────────────────

async function submitVintedListing(page: Page, screenshot: Screenshot): Promise<string> {
  const dryRun = process.env.KA_DRY_RUN === 'true'
  console.log(`[vinted-bot] ${dryRun ? 'DRY RUN — skipping submit' : 'submitting listing'}`)

  if (dryRun) {
    await screenshot('dry-run-before-submit')
    console.log('[vinted-bot] dry run complete — listing NOT submitted')
    return ''
  }

  const urlBeforeSubmit = page.url()

  const submitBtn = page.getByRole('button', { name: /Veröffentlichen|Hochladen|Upload|Publish/i }).first()
  if (await submitBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await submitBtn.click()
  } else {
    throw new Error('Vinted Veröffentlichen-Button nicht gefunden')
  }

  await screenshot('after-submit')

  // Wait for navigation to the listing page
  await page.waitForURL(
    (url) => url.href !== urlBeforeSubmit && (url.href.includes('/items/') || url.href.includes('/articles/')),
    { timeout: 45_000 }
  ).catch(async () => {
    await screenshot('submit-timeout')
    throw new Error(`Vinted: Seite hat nach dem Absenden nicht navigiert. URL: ${page.url()}`)
  })

  const landedUrl = page.url()
  console.log('[vinted-bot] listing published at:', landedUrl)
  return landedUrl
}

// ─── Photo download helper ────────────────────────────────────────────────────

async function downloadVintedPhoto(url: string, dir: string, index: number): Promise<string | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
    if (!response.ok) {
      console.warn(`[vinted-bot] photo ${index} download failed: HTTP ${response.status}`)
      return null
    }
    const contentType = response.headers.get('content-type') ?? 'image/jpeg'
    const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg'
    const filePath = path.join(dir, `vinted-photo-${index}.${ext}`)
    fs.writeFileSync(filePath, Buffer.from(await response.arrayBuffer()))
    return filePath
  } catch (err) {
    console.warn(`[vinted-bot] failed to download photo ${index}:`, err)
    return null
  }
}
