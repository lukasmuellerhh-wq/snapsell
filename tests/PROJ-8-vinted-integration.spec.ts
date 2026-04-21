import { test, expect, type Page } from '@playwright/test'

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function registerAndLogin(page: Page) {
  const email = `qa-proj8-${Date.now()}@test.com`
  const password = 'testpassword123'
  await page.goto('/signup')
  await page.getByLabel('E-Mail-Adresse').fill(email)
  await page.getByLabel('Passwort', { exact: true }).fill(password)
  await page.getByLabel('Passwort bestätigen').fill(password)
  await page.getByRole('button', { name: 'Registrieren' }).click()
  await page.waitForURL('/', { timeout: 25000 })
}

async function createItem(page: Page, overrides: Record<string, unknown> = {}) {
  const defaults = {
    title: 'Blaue Jeans von Zara',
    description: 'Kaum getragen, super Zustand',
    price: 25,
    category: 'Kleidung & Accessoires',
    condition: 'good',
  }
  const res = await page.evaluate(async (body) => {
    const r = await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return r.json()
  }, { ...defaults, ...overrides })
  await page.goto(`/items/${res.id}`)
  return res.id as string
}

test.describe.configure({ mode: 'serial' })

test.describe('PROJ-8: Vinted Integration', () => {

  // AC1 — "Publish to Vinted" button shown only for clothing category
  test('Vinted publish section is visible for Kleidung & Accessoires category', async ({ page }) => {
    await registerAndLogin(page)
    await createItem(page, { category: 'Kleidung & Accessoires', title: 'T-Shirt', description: 'Nice', price: 15 })
    await expect(page.getByText(/auf vinted veröffentlichen/i).first()).toBeVisible({ timeout: 8000 })
  })

  // Edge case — Vinted button hidden for non-fashion categories
  test('Vinted publish section is NOT shown for non-fashion categories', async ({ page }) => {
    await registerAndLogin(page)
    await createItem(page, { category: 'Elektronik', title: 'iPhone', description: 'Nice phone', price: 500 })
    // Vinted section heading should not be present
    await expect(page.getByText(/auf vinted veröffentlichen/i)).not.toBeVisible()
  })

  // AC7 — Settings page shows Vinted credentials section
  test('settings page shows Vinted-Konto section with email, password and shipping', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/settings')
    await expect(page.getByText(/vinted-konto/i)).toBeVisible()
    await expect(page.locator('#vinted-email')).toBeVisible()
    await expect(page.locator('#vinted-pw')).toBeVisible()
    await expect(page.locator('#vinted-shipping')).toBeVisible()
  })

  // AC7 — User can save Vinted credentials and default shipping
  test('user can save Vinted email, password and default shipping in settings', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/settings')
    await page.locator('#vinted-email').fill('mein@vinted.de')
    await page.locator('#vinted-pw').fill('mein-vinted-passwort')
    // Select default shipping
    await page.locator('#vinted-shipping').click()
    await page.getByRole('option', { name: 'Hermes' }).click()
    await page.getByRole('button', { name: /speichern/i }).click()
    await expect(page.getByText(/gespeichert/i)).toBeVisible({ timeout: 5000 })
  })

  // AC2 — Credentials sheet opens when no Vinted credentials stored
  test('Vinted credentials sheet opens on first publish attempt', async ({ page }) => {
    await registerAndLogin(page)
    await createItem(page, { category: 'Kleidung & Accessoires', title: 'T-Shirt', description: 'Nice', price: 15 })
    // Button should say "Vinted-Zugangsdaten hinterlegen" when no credentials
    const btn = page.getByRole('button', { name: /zugangsdaten hinterlegen/i })
    await expect(btn).toBeVisible({ timeout: 8000 })
    await btn.click()
    // Credentials sheet should open
    await expect(page.locator('#vinted-email')).toBeVisible({ timeout: 5000 })
    await expect(page.locator('#vinted-password')).toBeVisible()
  })

  // AC3 & AC4 — Fields review sheet opens with brand/size/color/condition after credentials
  test('VintedFieldsSheet opens with brand, size, color, condition fields', async ({ page }) => {
    await registerAndLogin(page)
    // Pre-set credentials via settings API
    await page.evaluate(async () => {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vintedEmail: 'test@vinted.de', vintedPassword: 'pw123' }),
      })
    })
    await createItem(page, { category: 'Kleidung & Accessoires', title: 'Jeans', description: 'Nice', price: 20 })
    // Button should say "Auf Vinted veröffentlichen" (credentials set)
    const btn = page.getByRole('button', { name: /auf vinted veröffentlichen/i })
    await expect(btn).toBeVisible({ timeout: 8000 })
    await btn.click()
    // Fields sheet should open with the Vinted-specific fields
    await expect(page.getByText(/vinted-felder prüfen/i)).toBeVisible({ timeout: 5000 })
    await expect(page.getByLabel(/marke/i)).toBeVisible()
    await expect(page.getByText(/keine marke/i)).toBeVisible()
    await expect(page.getByText(/größe/i).first()).toBeVisible()
    await expect(page.getByText(/farbe/i).first()).toBeVisible()
    await expect(page.getByText(/zustand/i).first()).toBeVisible()
  })

  // AC4 — User can select "No Brand" and proceed without a brand name
  test('user can select Keine Marke / No Brand and submit fields', async ({ page }) => {
    await registerAndLogin(page)
    await page.evaluate(async () => {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vintedEmail: 'test@vinted.de', vintedPassword: 'pw123' }),
      })
    })
    await createItem(page, { category: 'Kleidung & Accessoires', title: 'Jeans', description: 'Nice', price: 20 })
    const btn = page.getByRole('button', { name: /auf vinted veröffentlichen/i })
    await expect(btn).toBeVisible({ timeout: 8000 })
    await btn.click()
    await expect(page.getByText(/vinted-felder prüfen/i)).toBeVisible({ timeout: 5000 })
    // Check "No Brand" checkbox
    await page.locator('#no-brand').click()
    // Select size
    await page.getByRole('combobox').filter({ hasText: /größe wählen/i }).click()
    await page.getByRole('option', { name: 'M' }).click()
    // Select color
    await page.getByRole('combobox').filter({ hasText: /farbe wählen/i }).click()
    await page.getByRole('option', { name: 'Schwarz' }).click()
    // Confirm button should now be enabled
    const confirmBtn = page.getByRole('button', { name: /auf vinted veröffentlichen/i }).last()
    await expect(confirmBtn).toBeEnabled()
  })

  // AC6 — Failure state shown when automation service unavailable
  test('shows failure state when automation service is unavailable', async ({ page }) => {
    await registerAndLogin(page)
    await page.evaluate(async () => {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vintedEmail: 'test@vinted.de', vintedPassword: 'pw123' }),
      })
    })
    await page.route(/\/api\/publish\/vinted/, async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Could not reach automation service', fallback: true }),
        })
      } else {
        await route.continue()
      }
    })
    await createItem(page, { category: 'Kleidung & Accessoires', title: 'Jeans', description: 'Nice', price: 20 })
    const btn = page.getByRole('button', { name: /auf vinted veröffentlichen/i })
    await expect(btn).toBeVisible({ timeout: 8000 })
    await btn.click()
    // Open fields sheet, select required fields, and confirm
    await expect(page.getByText(/vinted-felder prüfen/i)).toBeVisible({ timeout: 5000 })
    await page.locator('#no-brand').click()
    await page.getByRole('combobox').filter({ hasText: /größe wählen/i }).click()
    await page.getByRole('option', { name: 'M' }).click()
    await page.getByRole('combobox').filter({ hasText: /farbe wählen/i }).click()
    await page.getByRole('option', { name: 'Schwarz' }).click()
    await page.getByRole('button', { name: /auf vinted veröffentlichen/i }).last().click()
    // Should show failure state
    await expect(page.getByText(/veröffentlichung fehlgeschlagen/i)).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('button', { name: /erneut versuchen/i })).toBeVisible()
  })

  // AC5 — Success state shown with Vinted listing link after successful publish
  test('shows success banner with Vinted listing link after successful publish', async ({ page }) => {
    await registerAndLogin(page)
    await page.evaluate(async () => {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vintedEmail: 'test@vinted.de', vintedPassword: 'pw123' }),
      })
    })
    const FAKE_JOB_ID = 'vinted-job-123'
    const FAKE_URL = 'https://www.vinted.de/items/987654321'
    await page.route(/\/api\/publish\/vinted/, async (route) => {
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
    // Also intercept item update
    await page.route(/\/api\/items\//, async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'item-1' }) })
      } else {
        await route.continue()
      }
    })
    await createItem(page, { category: 'Kleidung & Accessoires', title: 'Jeans', description: 'Nice', price: 20 })
    const btn = page.getByRole('button', { name: /auf vinted veröffentlichen/i })
    await expect(btn).toBeVisible({ timeout: 8000 })
    await btn.click()
    await expect(page.getByText(/vinted-felder prüfen/i)).toBeVisible({ timeout: 5000 })
    await page.locator('#no-brand').click()
    await page.getByRole('combobox').filter({ hasText: /größe wählen/i }).click()
    await page.getByRole('option', { name: 'M' }).click()
    await page.getByRole('combobox').filter({ hasText: /farbe wählen/i }).click()
    await page.getByRole('option', { name: 'Schwarz' }).click()
    await page.getByRole('button', { name: /auf vinted veröffentlichen/i }).last().click()
    await expect(page.getByText(/wird auf vinted veröffentlicht/i)).toBeVisible({ timeout: 5000 })
    await page.waitForTimeout(8000) // Wait for polling cycle
    await expect(page.getByText(/auf vinted veröffentlicht/i)).toBeVisible({ timeout: 5000 })
    await expect(page.getByRole('link', { name: /anzeige auf vinted ansehen/i })).toBeVisible()
  })

  // Security — unauthenticated POST to /api/publish/vinted is blocked
  test('unauthenticated request to /api/publish/vinted is blocked', async ({ page }) => {
    await page.goto('/login')
    const status = await page.evaluate(async () => {
      const r = await fetch('/api/publish/vinted', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item: { title: 'Test' }, credentials: {} }),
        redirect: 'manual',
      })
      return r.status
    })
    expect([0, 307, 401]).toContain(status)
  })

  // Security — unauthenticated GET to /api/publish/vinted?jobId is blocked
  test('unauthenticated polling of /api/publish/vinted is blocked', async ({ page }) => {
    await page.goto('/login')
    const status = await page.evaluate(async () => {
      const r = await fetch('/api/publish/vinted?jobId=fake-job-id', { redirect: 'manual' })
      return r.status
    })
    expect([0, 307, 401]).toContain(status)
  })

})
