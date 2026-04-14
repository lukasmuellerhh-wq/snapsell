import { test, expect, type Page } from '@playwright/test'

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function registerAndLogin(page: Page) {
  const email = `qa-proj5-${Date.now()}@test.com`
  const password = 'testpassword123'
  await page.goto('/signup')
  await page.getByLabel('E-Mail-Adresse').fill(email)
  await page.getByLabel('Passwort', { exact: true }).fill(password)
  await page.getByLabel('Passwort bestätigen').fill(password)
  await page.getByRole('button', { name: 'Registrieren' }).click()
  await page.waitForURL('/', { timeout: 25000 })
  // Clear any stale settings from previous test in this browser context
  await page.evaluate(() => localStorage.removeItem('snapsell_settings'))
}

async function createFullItem(page: Page) {
  // Must be called while page is on '/' — creates item then navigates to it (single navigation)
  const res = await page.evaluate(async () => {
    const r = await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'iPhone 13 Pro',
        description: 'In very good condition, no scratches',
        price: 350,
        category: 'Elektronik',
        condition: 'good',
      }),
    })
    return r.json()
  })
  await page.goto(`/items/${res.id}`)
  return res.id as string
}

async function createIncompleteItem(page: Page) {
  const res = await page.evaluate(async () => {
    const r = await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Unvollständiger Artikel' }),
    })
    return r.json()
  })
  await page.goto(`/items/${res.id}`)
  return res.id as string
}

/** Set mock credentials in localStorage WHILE ON '/'. Call before createFullItem. */
async function setMockCredentials(page: Page) {
  await page.evaluate(() => {
    localStorage.setItem('snapsell_settings', JSON.stringify({
      kaEmail: 'test@test.com',
      kaPasswordEncrypted: 'fake', // non-empty = hasCredentials:true; kaIv empty = decryptPassword skipped
      kaIv: '',
      postcode: '',
      city: '',
    }))
  })
}

test.describe.configure({ mode: 'serial' })

test.describe('PROJ-5: Kleinanzeigen Publishing', () => {

  // AC1 — Publish button shown only when item has title + description + price
  test('publish button is shown when item has title, description and price', async ({ page }) => {
    await registerAndLogin(page)
    await createFullItem(page)
    // Button shows either "Auf Kleinanzeigen veröffentlichen" or "Zugangsdaten eingeben & veröffentlichen"
    await expect(page.getByRole('button', { name: /veröffentlichen/i })).toBeVisible()
  })

  // AC1 — Publish button disabled when item is incomplete
  test('publish button is disabled when item is missing description or price', async ({ page }) => {
    await registerAndLogin(page)
    await createIncompleteItem(page)
    // The helper text about missing fields is shown (canPublish = false)
    await expect(page.getByText(/Titel, Beschreibung und Preis erforderlich/i)).toBeVisible()
    // Button is disabled
    await expect(page.getByRole('button', { name: /veröffentlichen/i }).first()).toBeDisabled()
  })

  // AC2 — First-time: credentials sheet opens when no credentials stored
  test('credentials sheet opens on first publish attempt', async ({ page }) => {
    // registerAndLogin clears localStorage, so no credentials exist
    await registerAndLogin(page)
    await createFullItem(page)
    // Without credentials, button says "Zugangsdaten eingeben & veröffentlichen"
    const btn = page.getByRole('button', { name: /zugangsdaten eingeben/i })
    await expect(btn).toBeVisible({ timeout: 8000 })
    await btn.click()
    // Sheet should open with email + password fields
    await expect(page.locator('#ka-email')).toBeVisible({ timeout: 5000 })
    await expect(page.locator('#ka-password')).toBeVisible()
  })

  // AC2 — Credentials can be saved and are remembered
  test('credentials are saved and remembered after entry', async ({ page }) => {
    // registerAndLogin clears localStorage → no credentials
    await registerAndLogin(page)
    await createFullItem(page)
    const btn = page.getByRole('button', { name: /zugangsdaten eingeben/i })
    await expect(btn).toBeVisible({ timeout: 8000 })
    await btn.click()
    await expect(page.locator('#ka-email')).toBeVisible({ timeout: 5000 })
    await page.locator('#ka-email').fill('mein@kleinanzeigen.de')
    await page.locator('#ka-password').fill('mein-passwort')
    await page.getByRole('button', { name: /speichern & veröffentlichen/i }).click()
    // After saving, button should say "Auf Kleinanzeigen veröffentlichen"
    await expect(page.getByRole('button', { name: /auf kleinanzeigen veröffentlichen/i })).toBeVisible({ timeout: 5000 })
  })

  // AC6 — Failure state: fallback option offered when service unavailable
  test('shows failure state with fallback when automation service is unavailable', async ({ page }) => {
    await registerAndLogin(page)
    await setMockCredentials(page)  // set while on '/', before navigating to item
    // Set up route mock before navigating to item page
    await page.route(/\/api\/publish\/kleinanzeigen/, async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'KA_AUTOMATION_URL not configured', fallback: true }),
        })
      } else {
        await route.continue()
      }
    })
    await createFullItem(page)  // navigates to item page once, button shows "Auf Kleinanzeigen..."
    await page.getByRole('button', { name: /auf kleinanzeigen veröffentlichen/i }).click()
    await expect(page.getByText(/veröffentlichung fehlgeschlagen/i)).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('button', { name: /manuell öffnen/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /erneut versuchen/i })).toBeVisible()
  })

  // AC6 — Retry resets to idle state
  test('retry button resets publish state to idle', async ({ page }) => {
    await registerAndLogin(page)
    await setMockCredentials(page)
    await page.route(/\/api\/publish\/kleinanzeigen/, async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Service unavailable', fallback: true }),
        })
      } else {
        await route.continue()
      }
    })
    await createFullItem(page)
    await page.getByRole('button', { name: /auf kleinanzeigen veröffentlichen/i }).click()
    await expect(page.getByText(/veröffentlichung fehlgeschlagen/i)).toBeVisible({ timeout: 10000 })
    await page.getByRole('button', { name: /erneut versuchen/i }).click()
    await expect(page.getByRole('button', { name: /auf kleinanzeigen veröffentlichen/i })).toBeVisible()
  })

  // AC5 — Success banner shown with listing URL when job completes
  test('success banner is shown with listing link after successful publish', async ({ page }) => {
    await registerAndLogin(page)
    await setMockCredentials(page)
    const FAKE_JOB_ID = 'test-job-123'
    const FAKE_URL = 'https://www.kleinanzeigen.de/s-anzeige/test-listing/12345-01-0'
    await page.route(/\/api\/publish\/kleinanzeigen/, async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ jobId: FAKE_JOB_ID }),
        })
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'done', listingUrl: FAKE_URL }),
        })
      }
    })
    await createFullItem(page)
    await page.getByRole('button', { name: /auf kleinanzeigen veröffentlichen/i }).click()
    await expect(page.getByText(/wird veröffentlicht/i)).toBeVisible({ timeout: 5000 })
    // Wait for polling interval (3s) to fire and return done status, then render
    await page.waitForTimeout(8000)
    await expect(page.getByText(/auf kleinanzeigen veröffentlicht/i)).toBeVisible({ timeout: 5000 })
    await expect(page.getByRole('link', { name: /anzeige ansehen/i })).toBeVisible()
  })

  // AC8 — Settings page has location (postcode/city) fields
  test('settings page shows location and Kleinanzeigen credentials fields', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/settings')
    await expect(page.getByLabel(/postleitzahl/i)).toBeVisible()
    await expect(page.getByLabel(/stadt/i)).toBeVisible()
    await expect(page.getByText(/kleinanzeigen/i).first()).toBeVisible()
  })

  // AC8 — Default location can be saved in settings
  test('user can save default postcode in settings', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/settings')
    await page.getByLabel(/postleitzahl/i).fill('10115')
    await page.getByLabel(/stadt/i).fill('Berlin')
    await page.getByRole('button', { name: /speichern/i }).click()
    await expect(page.getByText(/gespeichert/i)).toBeVisible({ timeout: 5000 })
  })

  // Security — unauthenticated POST to publish route is blocked
  test('unauthenticated request to /api/publish/kleinanzeigen is blocked', async ({ page }) => {
    await page.goto('/login')
    const status = await page.evaluate(async () => {
      const r = await fetch('/api/publish/kleinanzeigen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item: { title: 'Test' } }),
        redirect: 'manual',
      })
      return r.status
    })
    expect([0, 307, 401]).toContain(status)
  })

})
