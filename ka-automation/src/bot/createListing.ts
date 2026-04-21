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

  // Continuously dismiss the GDPR/cookie consent banner using Playwright (not in-page JS).
  // The modal is a React component that re-mounts after every navigation.
  // In-page element.click() doesn't reliably dismiss it — Playwright's click() does.
  // We poll every 800ms for the duration of the bot run.
  const bannerPoller = setInterval(() => {
    dismissCookieBanner(page).catch(() => {})
  }, 800)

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
    clearInterval(bannerPoller)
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

  // Some categories show radio-button options that must be selected before submitting
  await selectCategoryRadioIfPresent(page)
  await screenshot('after-category-select')

  // Fill remaining fields
  await fillListingDetails(page, item, localPhotoPaths)
  await screenshot('after-fill-before-submit')

  return await submitAndCaptureUrl(page, screenshot)
}

// ─── Category radio selection ─────────────────────────────────────────────────

// When a catId is passed in the URL, Kleinanzeigen sometimes still renders
// a radio-button group asking the user to confirm the exact subcategory.
// We pick the first option (the top suggestion) to unblock form submission.
//
// The radios use name="catId" but are visually hidden (opacity:0 / clip).
// Playwright's click() won't reach them — we use JS dispatchEvent instead.
async function selectCategoryRadioIfPresent(page: Page): Promise<void> {
  try {
    // Wait briefly for the form to settle before checking
    await page.waitForTimeout(500)

    // Strategy 1: input[type="radio"][name="catId"] — KA's category radio group
    const catRadio = page.locator('input[type="radio"][name="catId"]').first()
    if (await catRadio.count().then(n => n > 0).catch(() => false)) {
      const checked = await catRadio.isChecked().catch(() => false)
      if (!checked) {
        // Use JS click — these inputs are visually hidden so Playwright's click() fails
        await catRadio.evaluate((el) => {
          (el as any).click()
          el.dispatchEvent(new Event('change', { bubbles: true }))
        })
        console.log('[bot] selected first category radio (name=catId)')
        await page.waitForTimeout(300)
        return
      }
      console.log('[bot] category radio already checked — skipping')
      return
    }

    // Strategy 2: any input[type="radio"] that is NOT in the Gebot/Gesuch row
    // (the offer/search toggle also uses radios, so skip those)
    const allRadios = page.locator('input[type="radio"]')
    const count = await allRadios.count()
    for (let i = 0; i < count; i++) {
      const radio = allRadios.nth(i)
      const name = await radio.getAttribute('name').catch(() => '')
      if (name === 'adType' || name === 'type') continue // skip offer/search toggle
      const checked = await radio.isChecked().catch(() => false)
      if (!checked) {
        await radio.evaluate((el) => {
          (el as any).click()
          el.dispatchEvent(new Event('change', { bubbles: true }))
        })
        console.log(`[bot] selected unchecked radio (name=${name}, strategy 2)`)
        await page.waitForTimeout(300)
        return
      }
    }

    // Strategy 3: click the label text matching a known category breadcrumb
    const categoryLabel = page.locator('label').filter({ hasText: /→/ }).first()
    if (await categoryLabel.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await categoryLabel.click()
      console.log('[bot] clicked category label (strategy 3)')
      return
    }

    console.log('[bot] no unselected category radio found — form may not require one')
  } catch (err) {
    console.warn('[bot] category radio selection error:', err)
  }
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

  // Photos — dismiss banner one more time right before upload in case it re-appeared
  await dismissCookieBanner(page)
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

  // The upload zone is a <button> — not an <input type="file">.
  // Clicking it opens a native file chooser. We intercept that chooser event
  // and set files on it — this is the correct Playwright pattern for custom upload UIs.
  const uploadBtn = page.getByRole('button', { name: /Zieh deine Fotos hier/i }).first()

  try {
    await uploadBtn.waitFor({ state: 'visible', timeout: 10_000 })
    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 10_000 }),
      uploadBtn.click(),
    ])
    await fileChooser.setFiles(localPhotoPaths)
    console.log('[bot] photo file chooser: files set successfully')
  } catch (err) {
    console.warn('[bot] photo upload failed:', err)
    return
  }

  // Wait for thumbnails to render
  await page.waitForTimeout(4_000)
  console.log('[bot] photo upload step complete')
}

// ─── Submit ───────────────────────────────────────────────────────────────────

async function submitAndCaptureUrl(page: Page, screenshot: Screenshot): Promise<string> {
  console.log('[bot] submitting listing')

  // Dismiss GDPR banner one more time — it can re-appear and block clicks
  await dismissCookieBanner(page)

  // KA_DRY_RUN=true → save as draft ("Entwurf speichern") — safe for testing
  // KA_DRY_RUN=false/unset → publish live ("Anzeige aufgeben")
  const dryRun = process.env.KA_DRY_RUN === 'true'
  const submitBtn = page.getByRole('button', { name: /Anzeige aufgeben|Jetzt inserieren/i }).first()
  const draftBtn = page.getByRole('button', { name: 'Entwurf speichern' }).first()

  const urlBeforeSubmit = page.url()

  if (dryRun) {
    console.log('[bot] DRY RUN — saving as draft instead of publishing')
    if (await draftBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await draftBtn.click()
      await screenshot('after-draft-save')
      // Draft save may show a confirmation popup instead of navigating — that's fine.
      // Wait briefly, then return empty string (no real listing URL in dry run).
      await page.waitForTimeout(2_000)
      console.log('[bot] draft saved successfully — ignoring any post-save popups')
      return ''
    } else {
      throw new Error('Entwurf-speichern-Button nicht gefunden')
    }
  } else {
    console.log('[bot] PRODUCTION — publishing listing')
    if (await submitBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await submitBtn.click()
    } else if (await draftBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
      console.warn('[bot] publish button not found — falling back to draft')
      await draftBtn.click()
    } else {
      throw new Error('Kein Absende-Button gefunden')
    }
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
    console.log(`[bot] downloading photo ${index} from: ${url.slice(0, 120)}…`)
    const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
    if (!response.ok) {
      const body = await response.text().catch(() => '')
      console.warn(`[bot] photo ${index} download failed: HTTP ${response.status} — ${body.slice(0, 200)}`)
      return null
    }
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
