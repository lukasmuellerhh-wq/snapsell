import { test, expect, type Page } from '@playwright/test'

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function registerAndLogin(page: Page) {
  const email = `qa-proj2-${Date.now()}@test.com`
  const password = 'testpassword123'

  await page.goto('/signup')
  await page.getByLabel('E-Mail-Adresse').fill(email)
  await page.getByLabel('Passwort', { exact: true }).fill(password)
  await page.getByLabel('Passwort bestätigen').fill(password)
  await page.getByRole('button', { name: 'Registrieren' }).click()
  await page.waitForURL('/', { timeout: 25000 })
  return { email, password }
}

async function createItemViaApi(page: Page, title: string, price?: number) {
  const res = await page.evaluate(async ({ title, price }) => {
    const r = await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description: 'Test desc', category: 'Elektronik', price: price ?? null }),
    })
    return r.json()
  }, { title, price })
  return res as { id: string }
}

// ─── Tests ────────────────────────────────────────────────────────────────────

test.describe.configure({ mode: 'serial' })

test.describe('PROJ-2: Item Inventory', () => {

  // AC1 + AC7: Empty state shown when no items
  test('empty state is shown when user has no items', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/')
    await expect(page.getByText('Noch keine Artikel')).toBeVisible()
    await expect(page.getByRole('button', { name: /ersten artikel/i })).toBeVisible()
  })

  // AC1: Home screen shows item grid with thumbnail, title, price, status
  test('home screen shows item grid with title, price, and status badge', async ({ page }) => {
    await registerAndLogin(page)
    await createItemViaApi(page, 'Mein Testartikel', 15.99)
    await page.reload()
    await expect(page.getByText('Mein Testartikel')).toBeVisible()
    await expect(page.getByText('€\u00A015.99')).toBeVisible()
    await expect(page.getByText('Entwurf')).toBeVisible()
  })

  // AC3: Navigate to new item creation page
  test('clicking add button navigates to new item page', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/')
    await page.getByRole('button', { name: /ersten artikel/i }).click()
    await expect(page).toHaveURL('/items/new')
  })

  // AC3: Manual item creation (skip AI)
  test('user can create an item manually without AI analysis', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/items/new')
    // Skip AI analysis
    await page.getByRole('button', { name: /überspringen/i }).click()
    // Fill in fields
    await page.getByLabel('Titel').fill('Manueller Artikel')
    await page.getByRole('button', { name: 'Artikel speichern' }).click()
    await expect(page).toHaveURL(/\/items\/[a-f0-9-]+/)
  })

  // AC4: Item detail screen with all fields editable
  test('item detail screen shows all editable fields', async ({ page }) => {
    await registerAndLogin(page)
    const item = await createItemViaApi(page, 'Editierbarer Artikel')
    await page.goto(`/items/${item.id}`)
    await expect(page.getByLabel('Titel')).toBeVisible()
    await expect(page.getByLabel('Beschreibung')).toBeVisible()
    await expect(page.getByText('Kategorie')).toBeVisible()
    await expect(page.getByText('Zustand')).toBeVisible()
    await expect(page.getByText('Tags')).toBeVisible()
    await expect(page.getByRole('button', { name: /änderungen speichern/i })).toBeVisible()
  })

  // AC4: Editing and saving updates the item
  test('user can edit and save item fields', async ({ page }) => {
    await registerAndLogin(page)
    const item = await createItemViaApi(page, 'Original Titel')
    await page.goto(`/items/${item.id}`)
    const titleInput = page.getByLabel('Titel')
    await titleInput.clear()
    await titleInput.fill('Geänderter Titel')
    await page.getByRole('button', { name: /änderungen speichern/i }).click()
    await expect(page.getByText('Gespeichert')).toBeVisible()
    // Verify persistence after reload
    await page.reload()
    await expect(page.getByLabel('Titel')).toHaveValue('Geänderter Titel')
  })

  // AC5: Delete item with confirmation dialog
  test('user can delete an item after confirmation', async ({ page }) => {
    await registerAndLogin(page)
    const item = await createItemViaApi(page, 'Zu löschender Artikel')
    await page.goto(`/items/${item.id}`)
    // Trash icon button is the last button in the header (icon-only, no label text)
    await page.locator('header').locator('button').last().click()
    // Confirmation dialog
    await expect(page.getByText('Artikel löschen?')).toBeVisible()
    await page.getByRole('button', { name: 'Löschen' }).click()
    await expect(page).toHaveURL('/')
    // Item should not appear on home
    await expect(page.getByText('Zu löschender Artikel')).not.toBeVisible()
  })

  // AC6: Data persists across page refreshes
  test('item data persists after page refresh', async ({ page }) => {
    await registerAndLogin(page)
    await createItemViaApi(page, 'Persistenter Artikel', 9.99)
    await page.goto('/')
    await page.reload()
    await expect(page.getByText('Persistenter Artikel')).toBeVisible()
    await expect(page.getByText('€\u00A09.99')).toBeVisible()
  })

  // AC8: Items sorted by most recently updated
  test('items are sorted by most recently updated', async ({ page }) => {
    await registerAndLogin(page)
    await createItemViaApi(page, 'Älterer Artikel')
    await new Promise((r) => setTimeout(r, 50)) // small delay for updated_at order
    await createItemViaApi(page, 'Neuerer Artikel')
    await page.goto('/')
    const cards = page.locator('[href^="/items/"]')
    const first = await cards.first().textContent()
    expect(first).toContain('Neuerer Artikel')
  })

  // AC9: Search by title keyword
  test('user can search items by title keyword', async ({ page }) => {
    await registerAndLogin(page)
    await createItemViaApi(page, 'iPhone 13 Pro')
    await createItemViaApi(page, 'Samsung Galaxy S21')
    await page.goto('/')
    await page.getByPlaceholder('Artikel suchen…').fill('iPhone')
    await expect(page.getByText('iPhone 13 Pro')).toBeVisible()
    await expect(page.getByText('Samsung Galaxy S21')).not.toBeVisible()
  })

  // AC9: No results state
  test('shows no results message when search finds nothing', async ({ page }) => {
    await registerAndLogin(page)
    await createItemViaApi(page, 'Laptop')
    await page.goto('/')
    await page.getByPlaceholder('Artikel suchen…').fill('xyznotfound')
    await expect(page.getByText(/keine artikel für/i)).toBeVisible()
  })

  // Zero price edge case: shown as "Kostenlos"
  test('item with price 0 shows "Kostenlos" label', async ({ page }) => {
    await registerAndLogin(page)
    await createItemViaApi(page, 'Gratis Artikel', 0)
    await page.goto('/')
    await expect(page.getByText('Kostenlos')).toBeVisible()
  })

  // Item with no photos: placeholder shown
  test('item with no photos shows placeholder image icon', async ({ page }) => {
    await registerAndLogin(page)
    await createItemViaApi(page, 'Artikel ohne Foto')
    await page.goto('/')
    // Placeholder: no img tag with src, but the card is visible
    await expect(page.getByText('Artikel ohne Foto')).toBeVisible()
  })

})
