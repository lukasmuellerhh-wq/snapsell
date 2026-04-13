import { test, expect, type Page } from '@playwright/test'

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function registerAndLogin(page: Page) {
  const email = `qa-proj4-${Date.now()}@test.com`
  const password = 'testpassword123'
  await page.goto('/signup')
  await page.getByLabel('E-Mail-Adresse').fill(email)
  await page.getByLabel('Passwort', { exact: true }).fill(password)
  await page.getByLabel('Passwort bestätigen').fill(password)
  await page.getByRole('button', { name: 'Registrieren' }).click()
  await page.waitForURL('/', { timeout: 25000 })
}

async function createItemAndNavigate(page: Page, title = 'iPhone 13 Pro 256GB') {
  const res = await page.evaluate(async (t) => {
    const r = await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: t, category: 'Elektronik', condition: 'good' }),
    })
    return r.json()
  }, title)
  await page.goto(`/items/${res.id}`)
  return res.id as string
}

function mockPriceSuggestion(page: Page, response: object, delayMs = 0) {
  return page.route('/api/price-suggestion', async (route) => {
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response),
    })
  })
}

const GOOD_SUGGESTION = {
  suggestedPrice: 250,
  min: 180,
  max: 320,
  sourceCount: 12,
  rationale: 'Basierend auf 12 ähnlichen Anzeigen auf Kleinanzeigen.de und eBay.',
  sources: [
    { title: 'iPhone 13 Pro 256GB Space Grau', url: 'https://www.kleinanzeigen.de/s-anzeige/1', price: 240 },
    { title: 'Apple iPhone 13 Pro wie neu', url: 'https://www.ebay.de/itm/2', price: 260 },
  ],
}

const NEW_ITEM_SUGGESTION = {
  suggestedPrice: 899,
  min: 799,
  max: 999,
  sourceCount: 5,
  rationale: 'Neupreis laut aktuellem Markt.',
  sources: [
    { title: 'iPhone 13 Pro neu original', url: 'https://www.amazon.de/dp/1', price: 899 },
    { title: 'iPhone 13 Pro versiegelt', url: 'https://www.ebay.de/itm/3', price: 920 },
  ],
}

const NO_RESULTS = {
  suggestedPrice: null,
  min: null,
  max: null,
  sourceCount: 0,
  rationale: 'Keine vergleichbaren Anzeigen gefunden.',
}

// ─── Tests ────────────────────────────────────────────────────────────────────

test.describe.configure({ mode: 'serial' })

test.describe('PROJ-4: AI Price Suggestion', () => {

  // AC1 — Price suggestion button is shown on item edit screen
  test('price widget with suggestion button is visible on item detail screen', async ({ page }) => {
    await registerAndLogin(page)
    await createItemAndNavigate(page)
    // Price input visible
    await expect(page.locator('input[type="number"]')).toBeVisible()
    // Price label visible
    await expect(page.getByText('Preis (€)')).toBeVisible()
    // Sparkles icon button (Get suggestion) visible next to price input
    await expect(page.locator('button[title="KI-Preisvorschlag"]')).toBeVisible()
  })

  // AC1 — Button is disabled when title is empty
  test('suggestion button is disabled when item has no title', async ({ page }) => {
    await registerAndLogin(page)
    // Create item without title by going to an item where title is empty (manual edit)
    const res = await page.evaluate(async () => {
      const r = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Temp' }),
      })
      return r.json()
    })
    await page.goto(`/items/${res.id}`)
    // Clear title field
    await page.getByRole('textbox', { name: /titel/i }).fill('')
    // Suggestion button should be disabled (no title)
    await expect(page.locator('button[title="KI-Preisvorschlag"]')).toBeDisabled()
  })

  // AC6 — Loading spinner shown during web search
  test('loading spinner shown while price suggestion is loading', async ({ page }) => {
    await registerAndLogin(page)
    await createItemAndNavigate(page)
    await mockPriceSuggestion(page, GOOD_SUGGESTION, 800)
    await page.locator('button[title="KI-Preisvorschlag"]').click()
    // Spinner (animate-spin) should appear during loading
    await expect(page.locator('.animate-spin')).toBeVisible()
    // Wait for result
    await expect(page.getByText('Preisvorschlag')).toBeVisible({ timeout: 10000 })
  })

  // AC3 — Result shows suggested price, range, source count, rationale
  test('suggestion card shows price, range, source count and rationale', async ({ page }) => {
    await registerAndLogin(page)
    await createItemAndNavigate(page)
    await mockPriceSuggestion(page, GOOD_SUGGESTION)
    await page.locator('button[title="KI-Preisvorschlag"]').click()
    await expect(page.getByText('Preisvorschlag')).toBeVisible({ timeout: 10000 })
    // Suggested price displayed (the large price text, not the accept button)
    await expect(page.locator('p.text-2xl').filter({ hasText: '€250.00' })).toBeVisible()
    // Range and source count
    await expect(page.getByText(/180.*320.*12/)).toBeVisible()
    // Rationale text
    await expect(page.getByText(/Basierend auf 12/)).toBeVisible()
  })

  // AC4 — Accept button fills the price input
  test('accepting suggestion fills the price input field', async ({ page }) => {
    await registerAndLogin(page)
    await createItemAndNavigate(page)
    await mockPriceSuggestion(page, GOOD_SUGGESTION)
    await page.locator('button[title="KI-Preisvorschlag"]').click()
    await expect(page.getByText('€250.00 übernehmen')).toBeVisible({ timeout: 10000 })
    await page.getByRole('button', { name: /250.*übernehmen/i }).click()
    // Price input should be filled with 250.00
    await expect(page.locator('input[type="number"]')).toHaveValue('250.00')
    // Suggestion card should be dismissed
    await expect(page.getByText('Preisvorschlag')).not.toBeVisible()
  })

  // AC4 — Dismiss button hides the suggestion card
  test('dismissing suggestion card hides it without changing price', async ({ page }) => {
    await registerAndLogin(page)
    await createItemAndNavigate(page)
    await mockPriceSuggestion(page, GOOD_SUGGESTION)
    await page.locator('button[title="KI-Preisvorschlag"]').click()
    await expect(page.getByText('Preisvorschlag')).toBeVisible({ timeout: 10000 })
    // Click the X dismiss button inside the suggestion card (scoped to suggestion card area)
    await page.locator('button.text-muted-foreground').last().click()
    await expect(page.getByText('Preisvorschlag')).not.toBeVisible()
    // Price input remains empty
    await expect(page.locator('input[type="number"]')).toHaveValue('')
  })

  // AC5 — Price suggestion is non-blocking (can skip entirely)
  test('user can save item without getting a price suggestion', async ({ page }) => {
    await registerAndLogin(page)
    await createItemAndNavigate(page)
    // Set a manual price
    await page.locator('input[type="number"]').fill('35')
    await page.getByRole('button', { name: /speichern/i }).click()
    // Page stays on item detail (or shows success toast)
    await expect(page.locator('input[type="number"]')).toHaveValue('35')
  })

  // AC7 — No results message shown when no comparable listings found
  test('shows "no comparable listings" message when API returns null price', async ({ page }) => {
    await registerAndLogin(page)
    await createItemAndNavigate(page, 'Sehr seltener Vintage Artikel')
    await mockPriceSuggestion(page, NO_RESULTS)
    await page.locator('button[title="KI-Preisvorschlag"]').click()
    await expect(page.getByText('Preisvorschlag')).toBeVisible({ timeout: 10000 })
    await expect(page.getByText(/keine vergleichbaren/i)).toBeVisible()
    // Accept button should NOT be shown when no price
    await expect(page.getByRole('button', { name: /übernehmen/i })).not.toBeVisible()
  })

  // AC7 — Error case: network failure shows toast error
  test('shows error toast when price suggestion API fails', async ({ page }) => {
    await registerAndLogin(page)
    await createItemAndNavigate(page)
    await page.route('/api/price-suggestion', async (route) => {
      await route.fulfill({ status: 500, body: '{"error":"Service unavailable"}' })
    })
    await page.locator('button[title="KI-Preisvorschlag"]').click()
    await expect(page.getByText(/preisvorschlag konnte nicht/i)).toBeVisible({ timeout: 10000 })
    // Widget returns to idle state (no suggestion card shown)
    await expect(page.getByText('Preisvorschlag')).not.toBeVisible()
  })

  // AC8 — Prices always in EUR
  test('suggested price and range are displayed in EUR', async ({ page }) => {
    await registerAndLogin(page)
    await createItemAndNavigate(page)
    await mockPriceSuggestion(page, GOOD_SUGGESTION)
    await page.locator('button[title="KI-Preisvorschlag"]').click()
    await expect(page.getByText('Preisvorschlag')).toBeVisible({ timeout: 10000 })
    // EUR symbol present for suggested price (the large price text)
    await expect(page.locator('p.text-2xl').filter({ hasText: '€250.00' })).toBeVisible()
  })

  // Improvement — source links shown for second-hand items (up to 2)
  test('suggestion card shows up to 2 comparison links for second-hand items', async ({ page }) => {
    await registerAndLogin(page)
    await createItemAndNavigate(page)
    await mockPriceSuggestion(page, GOOD_SUGGESTION)
    await page.locator('button[title="KI-Preisvorschlag"]').click()
    await expect(page.getByText('Preisvorschlag')).toBeVisible({ timeout: 10000 })
    await expect(page.getByText('Vergleichsanzeige 1')).toBeVisible()
    await expect(page.getByText('Vergleichsanzeige 2')).toBeVisible()
    const links = page.getByRole('link', { name: /vergleichsanzeige/i })
    await expect(links).toHaveCount(2)
  })

  // Improvement — only 1 source link for new items
  test('suggestion card shows only 1 link for new items', async ({ page }) => {
    await registerAndLogin(page)
    // Create item with condition 'new'
    const res = await page.evaluate(async () => {
      const r = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'iPhone 13 Pro neu', category: 'Elektronik', condition: 'new' }),
      })
      return r.json()
    })
    await page.goto(`/items/${res.id}`)
    await page.route('/api/price-suggestion', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(NEW_ITEM_SUGGESTION) })
    })
    await page.locator('button[title="KI-Preisvorschlag"]').click()
    await expect(page.getByText('Preisvorschlag')).toBeVisible({ timeout: 10000 })
    await expect(page.getByText('Neupreis ansehen')).toBeVisible()
    const links = page.getByRole('link', { name: /neupreis ansehen/i })
    await expect(links).toHaveCount(1)
  })

  // Improvement — price widget available during item creation
  test('price widget is available on the create item review step', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/items/new')
    await page.getByRole('button', { name: /überspringen/i }).click()
    // PriceWidget should be visible at creation
    await expect(page.getByText('Preis (€)')).toBeVisible()
    await expect(page.locator('button[title="KI-Preisvorschlag"]')).toBeVisible()
    // Can set price manually before saving
    await page.getByLabel('Titel').fill('Testgerät')
    await page.locator('input[type="number"]').fill('49')
    await page.getByRole('button', { name: 'Artikel speichern' }).click()
    await page.waitForURL(/\/items\/[a-f0-9-]+/, { timeout: 15000 })
    // Price should be persisted on detail page
    await expect(page.locator('input[type="number"]')).toHaveValue('49')
  })

  // Security — unauthenticated request is blocked
  test('unauthenticated request to /api/price-suggestion is blocked', async ({ page }) => {
    await page.goto('/login')
    const result = await page.evaluate(async () => {
      const r = await fetch('/api/price-suggestion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'iPhone 13' }),
        redirect: 'manual',
      })
      return r.status
    })
    // Proxy 307 (opaque = 0) or route 401 — any means blocked
    expect([0, 307, 401]).toContain(result)
  })

})
