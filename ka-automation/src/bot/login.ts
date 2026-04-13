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
 *
 * Kleinanzeigen shows two different consent UIs:
 *   1. Simple banner: data-testid="gdpr-banner-accept"
 *   2. Full modal ("Willkommen bei Kleinanzeigen"): button "Alle akzeptieren"
 *
 * As a last resort, removes the banner from DOM via JS so it can't block clicks.
 */
export async function dismissCookieBanner(page: Page): Promise<void> {
  try {
    // Option 1: simple accept button
    const simpleAccept = page.getByTestId('gdpr-banner-accept')
    if (await simpleAccept.isVisible({ timeout: 3_000 })) {
      await simpleAccept.click()
      console.log('[bot] dismissed GDPR banner (simple accept)')
      await page.locator('#gdpr-banner, #consentBanner').waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {})
      return
    }
  } catch { /* not present */ }

  try {
    // Option 2: full modal "Alle akzeptieren" button
    const acceptAll = page.getByRole('button', { name: /Alle akzeptieren/i }).first()
    if (await acceptAll.isVisible({ timeout: 3_000 })) {
      await acceptAll.click()
      console.log('[bot] dismissed GDPR banner (Alle akzeptieren)')
      await page.locator('#gdpr-banner, #consentBanner').waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {})
      return
    }
  } catch { /* not present */ }

  // Option 3: nuclear — if the banner dialog is in the DOM and blocking clicks,
  // remove it via JavaScript so subsequent actions aren't intercepted
  try {
    const bannerVisible = await page.locator('#gdpr-banner, #consentBanner').isVisible({ timeout: 1_000 }).catch(() => false)
    if (bannerVisible) {
      console.warn('[bot] GDPR banner still present — force-removing via JS')
      // Use a string expression so TypeScript doesn't type-check browser globals
      await page.evaluate(`
        document.querySelector('#gdpr-banner')?.remove();
        document.querySelector('#consentBanner')?.remove();
        document.querySelectorAll('[class*="gdpr"],[class*="consent"],[class*="cookie"]').forEach(function(el) {
          var s = window.getComputedStyle(el);
          if (s.position === 'fixed' || s.position === 'absolute') el.style.display = 'none';
        });
      `)
      console.log('[bot] GDPR banner force-removed')
    }
  } catch { /* ignore */ }
}
