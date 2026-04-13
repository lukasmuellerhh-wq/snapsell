import { chromium, Page } from 'playwright'
import * as path from 'path'
import * as fs from 'fs'
import * as os from 'os'
import { ItemData, Credentials } from '../types'
import { login, dismissCookieBanner } from './login'
import { resolveCategory, resolveCondition } from './categoryMap'

const SCREENSHOT_DIR = '/tmp/ka-screenshots'
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true })

/** Returns the directory where screenshots for a given jobId are stored. */
export function screenshotDirForJob(jobId: string): string {
  const dir = path.join(SCREENSHOT_DIR, jobId)
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

export async function takeScreenshot(page: Page, label: string, jobId: string): Promise<string | null> {
  try {
    const dir = screenshotDirForJob(jobId)
    const index = fs.readdirSync(dir).length
    const filePath = path.join(dir, `${String(index).padStart(2, '0')}-${label}.png`)
    await page.screenshot({ path: filePath, fullPage: true })
    console.log(`[bot] screenshot saved: ${filePath}`)
    return filePath
  } catch (err) {
    console.warn('[bot] screenshot failed:', err)
    return null
  }
}

/**
 * Main entry point called by the job queue.
 * Launches a headless browser, logs in, creates the listing, and returns the listing URL.
 */
export interface BotResult {
  listingUrl: string
  screenshotPaths: string[]
}

export async function runPublishBot(item: ItemData, credentials: Credentials, jobId: string): Promise<BotResult> {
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

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ka-photos-'))
  const localPhotoPaths: string[] = []

  try {
    if (item.photoUrls && item.photoUrls.length > 0) {
      console.log(`[bot] downloading ${item.photoUrls.length} photo(s)`)
      for (let i = 0; i < Math.min(item.photoUrls.length, 10); i++) {
        const photoPath = await downloadPhoto(item.photoUrls[i], tempDir, i)
        if (photoPath) localPhotoPaths.push(photoPath)
      }
    }

    // Step 1: Log in
    await login(page, credentials.email, credentials.password)
    await screenshot('after-login')

    // Step 2: Navigate to listing creation and publish
    const listingUrl = await createListing(page, item, localPhotoPaths, screenshot)


    return { listingUrl, screenshotPaths }
  } catch (err) {
    await screenshot('error')
    throw err
  } finally {
    await browser.close()
    fs.rmSync(tempDir, { recursive: true, force: true })
  }
}

// ─── Listing creation ─────────────────────────────────────────────────────────

type Screenshot = (label: string) => Promise<void>

async function createListing(page: Page, item: ItemData, localPhotoPaths: string[], screenshot: Screenshot): Promise<string> {
  console.log('[bot] navigating to listing wizard via "Inserieren" link')

  await page.getByRole('link', { name: 'Inserieren' }).click()
  await dismissCookieBanner(page)

  // Fill title — Kleinanzeigen uses it to auto-detect the category on Tab
  // Codegen: getByRole('textbox', { name: 'Titel' }) is the first input after clicking Inserieren
  const titleField = page.locator([
    'input[role="combobox"]',
    'input[placeholder*="Titel"]',
    'input[name*="title"]',
    '#postad-title',
  ].join(', ')).first()

  await titleField.waitFor({ state: 'visible', timeout: 15_000 })
  await titleField.click()
  await titleField.fill(item.title)
  await screenshot('title-filled')

  // Tab triggers category auto-detection
  await titleField.press('Tab')
  await page.waitForTimeout(2_000)
  await screenshot('after-tab-category-detection')

  // At this point Kleinanzeigen either shows a category suggestion panel or
  // navigates directly to the full form. We navigate to the form with our chosen
  // catId to ensure the correct category, then re-fill the title.
  const ka = resolveCategory(item.category)
  console.log(`[bot] navigating to form with category: ${ka.name} (id=${ka.id})`)
  await page.goto(
    `https://www.kleinanzeigen.de/p-anzeige-aufgeben-schritt2.html?catId=${ka.id}`,
    { waitUntil: 'domcontentloaded', timeout: 30_000 }
  )
  await dismissCookieBanner(page)

  // Wait for the full form and fill title again (new page load cleared it)
  await page.getByRole('textbox', { name: 'Titel' }).waitFor({ state: 'visible', timeout: 15_000 })
  await page.getByRole('textbox', { name: 'Titel' }).fill(item.title)
  await screenshot('form-ready')

  // Fill remaining fields
  await fillListingDetails(page, item, localPhotoPaths)
  await screenshot('after-fill-before-submit')

  return await submitAndCaptureUrl(page, screenshot)
}

// ─── Fill details form ────────────────────────────────────────────────────────

async function fillListingDetails(page: Page, item: ItemData, localPhotoPaths: string[]): Promise<void> {
  console.log('[bot] filling listing details')

  // Dismiss any cookie banner that appeared on the form page before interacting with fields
  await dismissCookieBanner(page)

  // Condition — codegen: button → scrollable dropdown → select option → Bestätigen
  await setCondition(page, item.condition)

  // Shipping — default to "Versand möglich" if not specified
  // Codegen: locator('label').filter({ hasText: 'Versand möglich' }).locator('circle').click()
  await setShipping(page, item.shipping)

  // Price — codegen: getByRole('textbox', { name: 'Preis' })
  if (item.price !== undefined) {
    await page.getByRole('textbox', { name: 'Preis' }).fill(String(Math.round(item.price)))
  }

  // Price type — default to "VB" (Verhandlungsbasis) which is most common for second-hand
  // Codegen: getByRole('combobox', { name: 'Festpreis Preistyp' }) → select option
  await setPriceType(page, item.priceType ?? 'VB')

  // Description — codegen: getByRole('textbox', { name: 'Beschreibung' })
  if (item.description) {
    await page.getByRole('textbox', { name: 'Beschreibung' }).fill(item.description)
  }

  // Location (postcode)
  if (item.postcode) {
    await setLocation(page, item.postcode)
  }

  // Photos
  if (localPhotoPaths.length > 0) {
    await uploadPhotos(page, localPhotoPaths)
  } else {
    console.warn('[bot] no local photos to upload — skipping')
  }
}

// ─── Condition ────────────────────────────────────────────────────────────────

async function setCondition(page: Page, internalCondition?: string): Promise<void> {
  const conditionText = resolveCondition(internalCondition)
  console.log(`[bot] setting condition: ${conditionText}`)

  // Codegen: button → scrollable-content dropdown → click option → Bestätigen button
  const conditionBtn = page.getByRole('button', { name: /Zustand auswählen|Bitte wählen/i }).first()
  if (await conditionBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await conditionBtn.click()

    // Wait for the dropdown/dialog and click the matching option
    // Codegen: getByTestId('scrollable-content').getByText('Sehr Gut')
    await page.getByTestId('scrollable-content').getByText(conditionText, { exact: false }).click()

    // Confirm selection
    await page.getByRole('button', { name: 'Bestätigen' }).click()
  } else {
    // Fallback: try select dropdown or radio buttons
    const conditionSelect = page.locator('select[name="condition"]').first()
    if (await conditionSelect.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await conditionSelect.selectOption({ label: conditionText })
    }
  }
}

// ─── Shipping ─────────────────────────────────────────────────────────────────

async function setShipping(page: Page, shippingOption?: string): Promise<void> {
  // Codegen: locator('label').filter({ hasText: 'Versand möglich' }).locator('circle').click()
  // Options observed: 'Nur Abholung', 'Versand möglich'
  const option = shippingOption === 'pickup' ? 'Nur Abholung' : 'Versand möglich'
  try {
    const label = page.locator('label').filter({ hasText: option })
    if (await label.first().isVisible({ timeout: 3_000 })) {
      await label.locator('circle').click()
      console.log(`[bot] shipping set to: ${option}`)
    }
  } catch {
    console.warn('[bot] shipping selector not found — skipping')
  }
}

// ─── Price type ───────────────────────────────────────────────────────────────

async function setPriceType(page: Page, priceType: string): Promise<void> {
  // Codegen: getByRole('combobox', { name: /Preistyp/ }) → getByText('VB' | 'Festpreis' | 'Zu verschenken')
  try {
    const combobox = page.getByRole('combobox', { name: /Preistyp/i }).first()
    if (await combobox.isVisible({ timeout: 3_000 })) {
      await combobox.click()
      await page.getByText(priceType, { exact: true }).click()
      console.log(`[bot] price type set to: ${priceType}`)
    }
  } catch {
    console.warn('[bot] price type selector not found — skipping')
  }
}

// ─── Location ─────────────────────────────────────────────────────────────────

async function setLocation(page: Page, postcode: string): Promise<void> {
  try {
    const postcodeInput = page.locator('input[placeholder*="PLZ"], input[placeholder*="Postleitzahl"], #postad-zip').first()
    if (await postcodeInput.isVisible({ timeout: 3_000 })) {
      await postcodeInput.fill(postcode)
      await page.keyboard.press('Tab')
      await page.waitForTimeout(500)
      // Select first autocomplete suggestion if it appears
      const suggestion = page.locator('.location-suggestion, [data-testid="location-suggestion"]').first()
      if (await suggestion.isVisible({ timeout: 2_000 }).catch(() => false)) {
        await suggestion.click()
      }
    }
  } catch {
    console.warn('[bot] postcode field not found — skipping')
  }
}

// ─── Photos ───────────────────────────────────────────────────────────────────

async function uploadPhotos(page: Page, localPhotoPaths: string[]): Promise<void> {
  console.log(`[bot] uploading ${localPhotoPaths.length} photo(s): ${localPhotoPaths.join(', ')}`)

  // Strategy 1: intercept the file chooser dialog triggered by clicking the upload zone.
  // This is the most reliable approach for custom drag-and-drop upload components.
  try {
    const uploadTriggers = [
      'text=Zieh deine Fotos hier her',
      '[class*="AddImage"], [class*="addImage"], [class*="add-image"]',
      '[class*="upload"] button, [class*="Upload"] button',
      'label[for*="file"], label[for*="image"], label[for*="photo"]',
    ]

    let triggered = false
    for (const trigger of uploadTriggers) {
      const el = page.locator(trigger).first()
      if (await el.isVisible({ timeout: 2_000 }).catch(() => false)) {
        console.log(`[bot] clicking upload trigger: ${trigger}`)
        const [fileChooser] = await Promise.all([
          page.waitForEvent('filechooser', { timeout: 5_000 }),
          el.click(),
        ])
        await fileChooser.setFiles(localPhotoPaths)
        console.log('[bot] file chooser: files set successfully')
        triggered = true
        break
      }
    }

    if (!triggered) {
      console.warn('[bot] no upload trigger found via file chooser — falling back to direct input')
      throw new Error('no trigger')
    }
  } catch {
    // Strategy 2: setInputFiles directly on a hidden input (works when the input is in the DOM)
    const allInputs = page.locator('input[type="file"]')
    const count = await allInputs.count()
    console.log(`[bot] direct input fallback — found ${count} file input(s)`)

    if (count === 0) {
      console.warn('[bot] no file input found — skipping photo upload')
      return
    }

    // Try each input until one accepts the files
    for (let i = count - 1; i >= 0; i--) {
      try {
        const input = allInputs.nth(i)
        await input.setInputFiles(localPhotoPaths)
        console.log(`[bot] setInputFiles succeeded on input[${i}]`)
        break
      } catch (err) {
        console.warn(`[bot] setInputFiles failed on input[${i}]:`, err)
      }
    }
  }

  // Wait for thumbnails/upload indicators
  await page.waitForTimeout(4_000)
  console.log('[bot] photo upload step complete')
}

// ─── Submit ───────────────────────────────────────────────────────────────────

async function submitAndCaptureUrl(page: Page, screenshot: Screenshot): Promise<string> {
  console.log('[bot] submitting listing')

  // Dismiss GDPR banner one more time — it can re-appear and block clicks
  await dismissCookieBanner(page)

  // Try the real publish button first, then fall back to saving as draft
  // The codegen showed "Entwurf speichern" (save draft) — the actual publish button
  // is likely "Anzeige aufgeben" or "Jetzt inserieren"
  const submitBtn = page.getByRole('button', { name: /Anzeige aufgeben|Jetzt inserieren/i }).first()
  const draftBtn = page.getByRole('button', { name: 'Entwurf speichern' }).first()

  const urlBeforeSubmit = page.url()

  if (await submitBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await submitBtn.click()
  } else if (await draftBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
    console.warn('[bot] publish button not found — saving as draft')
    await draftBtn.click()
  } else {
    throw new Error('Kein Absende-Button gefunden')
  }

  // Take screenshot right after clicking submit — shows the current page state
  await screenshot('after-submit')

  // Handle "Bitte füge ein Bild hinzu" modal — appears when no photos were uploaded.
  // Click "Ohne Bild veröffentlichen" to proceed without photos so the listing still goes through.
  const withoutImageBtn = page.getByRole('button', { name: /Ohne Bild veröffentlichen/i })
  if (await withoutImageBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
    console.warn('[bot] "no image" modal appeared — clicking "Ohne Bild veröffentlichen"')
    await withoutImageBtn.click()
    await screenshot('after-no-image-modal')
  }

  // Wait for any navigation away from the current page (URL change or full load)
  // We use a broad condition since the post-publish redirect URL varies
  await page.waitForURL(
    (url) => url.href !== urlBeforeSubmit,
    { timeout: 45_000 }
  ).catch(async () => {
    // Navigation didn't happen — take a screenshot showing why
    await screenshot('submit-failed')
    // Check for visible form validation error
    const errorText = await page.locator('[class*="error"], [class*="Error"], [role="alert"]')
      .first()
      .textContent({ timeout: 2_000 })
      .catch(() => null)
    console.error('[bot] page did not navigate after submit. Current URL:', page.url())
    if (errorText) throw new Error(`Formularfehler: ${errorText.trim()}`)
    throw new Error(`Seite hat nach dem Absenden nicht navigiert. Mögliche CAPTCHA- oder Validierungsfehler. URL: ${page.url()}`)
  })

  const landedUrl = page.url()
  console.log('[bot] navigated to:', landedUrl)

  return await extractListingUrl(page)
}

async function extractListingUrl(page: Page): Promise<string> {
  const currentUrl = page.url()

  // Already on the listing page
  if (currentUrl.includes('/s-anzeige/')) return currentUrl

  // Look for a link to the published listing on the success page
  const selectors = [
    'a[href*="/s-anzeige/"]',
    'a:has-text("Anzeige ansehen")',
    'a:has-text("Zur Anzeige")',
    '[data-testid="listing-link"]',
  ]

  for (const selector of selectors) {
    const link = page.locator(selector).first()
    if (await link.isVisible({ timeout: 2_000 }).catch(() => false)) {
      const href = await link.getAttribute('href')
      if (href) {
        return href.startsWith('http') ? href : `https://www.kleinanzeigen.de${href}`
      }
    }
  }

  console.log('[bot] listing URL not found on success page — returning current URL')
  return currentUrl
}

// ─── Photo download helper ────────────────────────────────────────────────────

async function downloadPhoto(url: string, dir: string, index: number): Promise<string | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
    if (!response.ok) return null
    const contentType = response.headers.get('content-type') ?? 'image/jpeg'
    const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg'
    const filePath = path.join(dir, `photo-${index}.${ext}`)
    fs.writeFileSync(filePath, Buffer.from(await response.arrayBuffer()))
    return filePath
  } catch (err) {
    console.warn(`[bot] failed to download photo ${index}:`, err)
    return null
  }
}
