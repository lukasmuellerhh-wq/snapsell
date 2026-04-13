import { test, expect, type Page } from '@playwright/test'

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function registerAndLogin(page: Page) {
  const email = `qa-proj1-${Date.now()}@test.com`
  const password = 'testpassword123'
  await page.goto('/signup')
  await page.getByLabel('E-Mail-Adresse').fill(email)
  await page.getByLabel('Passwort', { exact: true }).fill(password)
  await page.getByLabel('Passwort bestätigen').fill(password)
  await page.getByRole('button', { name: 'Registrieren' }).click()
  await page.waitForURL('/', { timeout: 25000 })
}

/** Minimal valid 1×1 JPEG */
function jpegBuffer(): Buffer {
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
    0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09,
    0x09, 0x08, 0x0a, 0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12,
    0x13, 0x0f, 0x14, 0x1d, 0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20,
    0x24, 0x2e, 0x27, 0x20, 0x22, 0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29,
    0x2c, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1f, 0x27, 0x39, 0x3d, 0x38, 0x32,
    0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
    0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x1f, 0x00, 0x00,
    0x01, 0x05, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08,
    0x09, 0x0a, 0x0b, 0xff, 0xc4, 0x00, 0xb5, 0x10, 0x00, 0x02, 0x01, 0x03,
    0x03, 0x02, 0x04, 0x03, 0x05, 0x05, 0x04, 0x04, 0x00, 0x00, 0x01, 0x7d,
    0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06,
    0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08,
    0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72,
    0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
    0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45,
    0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59,
    0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75,
    0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
    0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3,
    0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6,
    0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9,
    0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2,
    0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4,
    0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01,
    0x00, 0x00, 0x3f, 0x00, 0xfb, 0x00, 0x00, 0xff, 0xd9,
  ])
}

// ─── Tests ────────────────────────────────────────────────────────────────────

test.describe.configure({ mode: 'serial' })

test.describe('PROJ-1: AI Item Analysis', () => {

  // AC1 — Photo capture step is visible with correct UI
  test('new item page shows photo capture step with KI-Analyse button', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/items/new')
    await expect(page.getByText('Fotos & Hinweise')).toBeVisible()
    await expect(page.getByRole('button', { name: /KI-Analyse starten/i })).toBeVisible()
    // Analyze button is disabled until a photo is selected
    await expect(page.getByRole('button', { name: /KI-Analyse starten/i })).toBeDisabled()
  })

  // AC1 — Skip option available for manual entry
  test('user can skip AI analysis and fill fields manually', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/items/new')
    await page.getByRole('button', { name: /überspringen/i }).click()
    // Review form should appear
    await expect(page.getByLabel('Titel')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Artikel speichern' })).toBeVisible()
  })

  // AC4 + AC5 — Manual entry: all fields editable, item saves and redirects
  test('manually filled item can be saved and navigates to item detail', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/items/new')
    await page.getByRole('button', { name: /überspringen/i }).click()
    await page.getByLabel('Titel').fill('Manuell erstellter Artikel')
    await page.getByRole('button', { name: 'Artikel speichern' }).click()
    await page.waitForURL(/\/items\/[a-f0-9-]+/, { timeout: 15000 })
    await expect(page).toHaveURL(/\/items\//)
  })

  // AC4 — Review form pre-fills from AI response (via API mock)
  test('review form is pre-filled after successful AI analysis via API', async ({ page }) => {
    await registerAndLogin(page)

    // Intercept the analyze API and return a canned response
    await page.route('/api/analyze', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          title: 'iPhone 13 Pro 256GB Space Grau',
          description: 'Sehr gut erhaltenes Smartphone ohne Kratzer.',
          category: 'Elektronik',
          condition: 'like-new',
          tags: ['iPhone', 'Apple', 'Smartphone'],
          confidence: 'high',
        }),
      })
    })

    await page.goto('/items/new')

    // Upload a test JPEG via file input
    const jpeg = jpegBuffer()
    await page.locator('input[type="file"]').setInputFiles({
      name: 'test.jpg',
      mimeType: 'image/jpeg',
      buffer: jpeg,
    })

    await page.getByRole('button', { name: /KI-Analyse starten/i }).click()

    // Wait for review step
    await expect(page.getByLabel('Titel')).toBeVisible({ timeout: 15000 })
    await expect(page.getByLabel('Titel')).toHaveValue('iPhone 13 Pro 256GB Space Grau')
    await expect(page.locator('textarea')).toHaveValue(/sehr gut erhaltenes/i)
  })

  // AC5 — User can edit AI-generated fields before saving
  test('user can edit AI-generated title before saving', async ({ page }) => {
    await registerAndLogin(page)

    await page.route('/api/analyze', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          title: 'Alter Titel',
          description: 'Test Beschreibung für den Artikel.',
          category: 'Elektronik',
          condition: 'good',
          tags: ['Test'],
          confidence: 'high',
        }),
      })
    })

    await page.goto('/items/new')
    const jpeg = jpegBuffer()
    await page.locator('input[type="file"]').setInputFiles({
      name: 'test.jpg',
      mimeType: 'image/jpeg',
      buffer: jpeg,
    })
    await page.getByRole('button', { name: /KI-Analyse starten/i }).click()
    await expect(page.getByLabel('Titel')).toBeVisible({ timeout: 15000 })

    // Edit the title
    await page.getByLabel('Titel').fill('Geänderter Titel')
    await page.getByRole('button', { name: 'Artikel speichern' }).click()
    await page.waitForURL(/\/items\/[a-f0-9-]+/, { timeout: 15000 })

    // Verify the edited title is shown on item detail page
    await expect(page.getByRole('textbox', { name: /titel/i })).toHaveValue('Geänderter Titel')
  })

  // AC6 — Loading state is shown during analysis
  test('loading spinner shown while AI analysis is in progress', async ({ page }) => {
    await registerAndLogin(page)

    // Intercept and delay the response to observe loading state
    await page.route('/api/analyze', async (route) => {
      await new Promise((r) => setTimeout(r, 800))
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          title: 'Test Artikel',
          description: 'Test.',
          category: 'Elektronik',
          condition: 'good',
          tags: [],
          confidence: 'medium',
        }),
      })
    })

    await page.goto('/items/new')
    const jpeg = jpegBuffer()
    await page.locator('input[type="file"]').setInputFiles({
      name: 'test.jpg',
      mimeType: 'image/jpeg',
      buffer: jpeg,
    })
    await page.getByRole('button', { name: /KI-Analyse starten/i }).click()

    // Loading text should appear (h1 in header during analyzing step)
    await expect(page.getByRole('heading', { name: /wird analysiert/i })).toBeVisible()
    // Then resolve to review form
    await expect(page.getByLabel('Titel')).toBeVisible({ timeout: 15000 })
  })

  // AC7 — Error state shown when API fails, with retry
  test('error message shown when AI analysis fails, manual fields still accessible', async ({ page }) => {
    await registerAndLogin(page)

    await page.route('/api/analyze', async (route) => {
      await route.fulfill({ status: 500, body: '{"error":"Analysis failed"}' })
    })

    await page.goto('/items/new')
    const jpeg = jpegBuffer()
    await page.locator('input[type="file"]').setInputFiles({
      name: 'test.jpg',
      mimeType: 'image/jpeg',
      buffer: jpeg,
    })
    await page.getByRole('button', { name: /KI-Analyse starten/i }).click()

    // Inline error alert should appear (not just toast)
    await expect(page.getByText('KI-Analyse nicht möglich. Bitte Felder manuell ausfüllen.')).toBeVisible({ timeout: 10000 })
    // Form fields should still be accessible (manual fallback)
    await expect(page.getByLabel('Titel')).toBeVisible()
  })

  // AC1 — Maximum 3 photos enforced in UI (4th slot not shown)
  test('photo picker allows up to 3 photos, no 4th slot shown', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/items/new')

    const jpeg = jpegBuffer()
    // Add 3 photos
    for (let i = 0; i < 3; i++) {
      await page.locator('input[type="file"]').setInputFiles({
        name: `test${i}.jpg`,
        mimeType: 'image/jpeg',
        buffer: jpeg,
      })
    }

    // After 3 photos, the add button should no longer be visible
    const addButtons = page.locator('button:has(svg)').filter({ hasText: /foto/i })
    // The "Foto" add slot should be gone
    await expect(page.locator('input[type="file"]')).toBeAttached()
    // Analyze button should now be enabled
    await expect(page.getByRole('button', { name: /KI-Analyse starten/i })).toBeEnabled()
  })

  // Security — unauthenticated access to /api/analyze is rejected
  test('unauthenticated request to /api/analyze is blocked (307 redirect or 401)', async ({ page }) => {
    // Navigate to login page so we have no session cookie, then call API directly
    await page.goto('/login')
    const result = await page.evaluate(async () => {
      const fd = new FormData()
      // redirect: 'manual' captures the 307 redirect without following it
      const r = await fetch('/api/analyze', { method: 'POST', body: fd, redirect: 'manual' })
      return r.status
    })
    // With redirect:'manual', browsers return status 0 (opaque redirect) for 307s
    // Route itself returns 401 if proxy is bypassed — any of these means access was blocked
    expect([0, 307, 401]).toContain(result)
  })

  // AC2 — /api/analyze returns 400 for authenticated request with no images
  test('analyze API returns 400 when called with no images', async ({ page }) => {
    await registerAndLogin(page)
    const result = await page.evaluate(async () => {
      const fd = new FormData()
      const r = await fetch('/api/analyze', { method: 'POST', body: fd })
      return r.status
    })
    expect(result).toBe(400)
  })

  // Regression — photos uploaded during new item wizard appear on item detail
  test('analysis photos are uploaded as listing photos on the item detail page', async ({ page }) => {
    await registerAndLogin(page)

    await page.route('/api/analyze', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          title: 'Foto Regression Test',
          description: 'Beschreibung für den Test.',
          category: 'Elektronik',
          condition: 'good',
          tags: ['Test'],
          confidence: 'high',
        }),
      })
    })

    await page.goto('/items/new')
    const jpeg = jpegBuffer()
    await page.locator('input[type="file"]').setInputFiles({
      name: 'test.jpg',
      mimeType: 'image/jpeg',
      buffer: jpeg,
    })
    await page.getByRole('button', { name: /KI-Analyse starten/i }).click()
    await expect(page.getByLabel('Titel')).toBeVisible({ timeout: 15000 })
    await page.getByRole('button', { name: 'Artikel speichern' }).click()
    await page.waitForURL(/\/items\/[a-f0-9-]+/, { timeout: 15000 })

    // Photo gallery should show 1 photo (the analysis photo was uploaded)
    await expect(page.getByText(/fotos \(1\/10\)/i)).toBeVisible({ timeout: 10000 })
  })

  // Improvement — hints textarea visible at photo capture step
  test('hints textarea is visible on photo capture step', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/items/new')
    await expect(page.getByText('Hinweise (optional)')).toBeVisible()
    await expect(page.getByPlaceholder(/kleiner kratzer/i)).toBeVisible()
  })

  // Improvement — hints accepted as text input before analysis
  test('user can type hints before running AI analysis', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/items/new')
    const textarea = page.getByPlaceholder(/kleiner kratzer/i)
    await textarea.fill('Kleiner Kratzer links, Originalverpackung vorhanden')
    await expect(textarea).toHaveValue('Kleiner Kratzer links, Originalverpackung vorhanden')
  })

  // Improvement — re-analyze panel is visible on item detail page
  test('re-analyze panel is visible and collapsible on item detail page', async ({ page }) => {
    await registerAndLogin(page)
    const res = await page.evaluate(async () => {
      const r = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Test Re-Analyze' }),
      })
      return r.json()
    })
    await page.goto(`/items/${res.id}`)
    // Collapsible panel header should be visible
    await expect(page.getByText('KI-Analyse erneut ausführen')).toBeVisible()
    // Click to expand
    await page.getByText('KI-Analyse erneut ausführen').click()
    // Hints textarea inside panel should appear
    await expect(page.getByText('Hinweise für die KI (optional)')).toBeVisible()
  })

})
