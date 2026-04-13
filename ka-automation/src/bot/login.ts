import { Page } from 'playwright'

const KA_HOME_URL = 'https://www.kleinanzeigen.de'

/**
 * Log into Kleinanzeigen.de using the provided credentials.
 * Flow recorded via Playwright codegen:
 *   1. Homepage → accept GDPR banner
 *   2. Click login button (data-testid="login-button")
 *   3. Fill email → click "Weiter"
 *   4. Fill password → click "Einloggen"
 */
export async function login(page: Page, email: string, password: string): Promise<void> {
  console.log('[login] navigating to kleinanzeigen.de')
  await page.goto(KA_HOME_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 })

  // Accept GDPR/cookie consent banner
  await dismissCookieBanner(page)

  // Open login dialog
  console.log('[login] opening login dialog')
  await page.getByTestId('login-button').click()

  // Step 1: email
  await page.getByRole('textbox', { name: 'E-mail' }).fill(email)
  await page.getByRole('button', { name: 'Weiter' }).click()

  // Step 2: password (appears after "Weiter")
  await page.getByRole('textbox', { name: 'Passwort' }).waitFor({ state: 'visible', timeout: 10_000 })
  await page.getByRole('textbox', { name: 'Passwort' }).click()
  await page.getByRole('textbox', { name: 'Passwort' }).fill(password)
  await page.getByRole('button', { name: 'Einloggen' }).click()

  // Wait for redirect away from login state
  await page.waitForURL(
    (url) => !url.href.includes('einloggen') && !url.href.includes('login'),
    { timeout: 20_000 }
  ).catch(() => {
    throw new Error('Login fehlgeschlagen — bitte E-Mail und Passwort prüfen')
  })

  console.log('[login] successfully logged in as', email)
}

/**
 * Accept the GDPR cookie consent banner if visible.
 * Exported so createListing.ts can call it after each navigation.
 * Codegen shows: getByTestId('gdpr-banner-accept')
 */
export async function dismissCookieBanner(page: Page): Promise<void> {
  try {
    const banner = page.getByTestId('gdpr-banner-accept')
    if (await banner.isVisible({ timeout: 3_000 })) {
      await banner.click()
      console.log('[bot] dismissed GDPR cookie banner')
      // Wait for the dialog to fully disappear before continuing
      await page.locator('#gdpr-banner, #consentBanner').waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {})
    }
  } catch {
    // Banner not present — continue
  }
}
