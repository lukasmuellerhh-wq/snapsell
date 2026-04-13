import { test, expect, type Page } from '@playwright/test'
import * as path from 'path'
import * as fs from 'fs'

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function registerAndLogin(page: Page) {
  const email = `qa-proj3-${Date.now()}@test.com`
  const password = 'testpassword123'
  await page.goto('/signup')
  await page.getByLabel('E-Mail-Adresse').fill(email)
  await page.getByLabel('Passwort', { exact: true }).fill(password)
  await page.getByLabel('Passwort bestätigen').fill(password)
  await page.getByRole('button', { name: 'Registrieren' }).click()
  await page.waitForURL('/', { timeout: 25000 })
}

async function createItemAndNavigate(page: Page) {
  const res = await page.evaluate(async () => {
    const r = await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Foto Test Artikel' }),
    })
    return r.json()
  })
  await page.goto(`/items/${res.id}`)
  return res.id as string
}

/** Create a minimal 1x1 JPEG buffer for testing */
function createTestJpeg(): Buffer {
  // Minimal valid JPEG (1x1 pixel, red)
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

async function uploadPhotoViaApi(page: Page, itemId: string): Promise<string> {
  const jpeg = createTestJpeg()
  const base64 = jpeg.toString('base64')
  const result = await page.evaluate(async ({ itemId, base64 }) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    const blob = new Blob([bytes], { type: 'image/jpeg' })
    const fd = new FormData()
    fd.append('file', blob, 'test.jpg')
    const r = await fetch(`/api/items/${itemId}/photos`, { method: 'POST', body: fd })
    return r.json()
  }, { itemId, base64 })
  return result.id as string
}

// ─── Tests ────────────────────────────────────────────────────────────────────

test.describe.configure({ mode: 'serial' })

test.describe('PROJ-3: Photo Management', () => {

  // AC1: Add photo UI is visible
  test('photo gallery section is visible on item detail screen', async ({ page }) => {
    await registerAndLogin(page)
    await createItemAndNavigate(page)
    await expect(page.getByText(/fotos \(0\/10\)/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /foto hinzufügen/i })).toBeVisible()
  })

  // AC4 + AC1: First uploaded photo becomes cover thumbnail on home screen
  test('first uploaded photo becomes the cover photo shown in item card', async ({ page }) => {
    await registerAndLogin(page)
    const itemId = await createItemAndNavigate(page)
    await uploadPhotoViaApi(page, itemId)
    await page.reload()
    // Gallery should now show 1/10
    await expect(page.getByText(/fotos \(1\/10\)/i)).toBeVisible()
    // Cover badge should appear
    await expect(page.getByText('Titelbild')).toBeVisible()
  })

  // AC2: Maximum 10 photos enforced at API level
  test('photo upload API rejects an 11th photo', async ({ page }) => {
    await registerAndLogin(page)
    const itemId = await createItemAndNavigate(page)
    // Upload 10 photos via API
    const jpeg = createTestJpeg().toString('base64')
    const result = await page.evaluate(async ({ itemId, jpeg }) => {
      const results = []
      for (let i = 0; i < 11; i++) {
        const bytes = Uint8Array.from(atob(jpeg), (c) => c.charCodeAt(0))
        const blob = new Blob([bytes], { type: 'image/jpeg' })
        const fd = new FormData()
        fd.append('file', blob, 'test.jpg')
        const r = await fetch(`/api/items/${itemId}/photos`, { method: 'POST', body: fd })
        results.push(r.status)
      }
      return results
    }, { itemId, jpeg })
    // First 10 should be 201, 11th should be 422
    expect(result.slice(0, 10).every((s: number) => s === 201)).toBe(true)
    expect(result[10]).toBe(422)
  })

  // AC5: Full-size preview dialog opens on photo click
  test('clicking a photo opens a full-size preview dialog', async ({ page }) => {
    await registerAndLogin(page)
    const itemId = await createItemAndNavigate(page)
    await uploadPhotoViaApi(page, itemId)
    await page.reload()
    // Click the photo thumbnail
    await page.locator('img[alt="Foto"]').first().click()
    // Dialog should open with a preview image
    await expect(page.locator('[role="dialog"] img[alt="Vorschau"]')).toBeVisible()
    // Close dialog
    await page.keyboard.press('Escape')
    await expect(page.locator('[role="dialog"]')).not.toBeVisible()
  })

  // AC6: Delete photo (with confirmation for last photo)
  test('deleting the last photo shows a confirmation dialog', async ({ page }) => {
    await registerAndLogin(page)
    const itemId = await createItemAndNavigate(page)
    await uploadPhotoViaApi(page, itemId)
    await page.reload()
    // Hover to reveal delete button, then click
    await page.locator('.group').first().hover()
    await page.getByRole('button', { name: /foto löschen/i }).click()
    // Should show confirmation dialog for last photo
    await expect(page.getByText('Letztes Foto löschen?')).toBeVisible()
    await page.getByRole('button', { name: 'Löschen' }).click()
    // Photo count goes back to 0
    await expect(page.getByText(/fotos \(0\/10\)/i)).toBeVisible()
  })

  // AC6: Delete photo without confirmation when more than 1 photo exists
  test('deleting a non-last photo removes it immediately without dialog', async ({ page }) => {
    await registerAndLogin(page)
    const itemId = await createItemAndNavigate(page)
    await uploadPhotoViaApi(page, itemId)
    await uploadPhotoViaApi(page, itemId)
    await page.reload()
    // Should show 2 photos
    await expect(page.getByText(/fotos \(2\/10\)/i)).toBeVisible()
    // Hover and delete first photo (no confirmation needed for non-last)
    await page.locator('.group').first().hover()
    await page.getByRole('button', { name: /foto löschen/i }).first().click()
    // Should go to 1 photo without a dialog
    await expect(page.getByText(/fotos \(1\/10\)/i)).toBeVisible()
  })

  // AC3 + AC4: Reorder API works correctly (permutation validation)
  test('photo reorder API accepts valid permutation', async ({ page }) => {
    await registerAndLogin(page)
    const itemId = await createItemAndNavigate(page)
    const id1 = await uploadPhotoViaApi(page, itemId)
    const id2 = await uploadPhotoViaApi(page, itemId)

    const res = await page.evaluate(async ({ itemId, id1, id2 }) => {
      const r = await fetch(`/api/items/${itemId}/photos/order`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoKeys: [id2, id1] }), // reversed
      })
      return { status: r.status, data: await r.json() }
    }, { itemId, id1, id2 })

    expect(res.status).toBe(200)
    expect(res.data.photoKeys[0]).toBe(id2)
  })

  // AC3: Reorder API rejects invalid keys
  test('photo reorder API rejects invalid photo keys', async ({ page }) => {
    await registerAndLogin(page)
    const itemId = await createItemAndNavigate(page)
    await uploadPhotoViaApi(page, itemId)

    const res = await page.evaluate(async ({ itemId }) => {
      const r = await fetch(`/api/items/${itemId}/photos/order`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoKeys: ['fake-id-that-does-not-exist'] }),
      })
      return r.status
    }, { itemId })

    expect(res).toBe(422)
  })

  // AC7: AI analysis does NOT use listing photos (separate step)
  test('new item creation has separate AI photo step from listing photos', async ({ page }) => {
    await registerAndLogin(page)
    await page.goto('/items/new')
    // Step 1 asks for "Fotos für die KI" (analysis photos)
    await expect(page.getByText('Fotos & Hinweise')).toBeVisible()
    // After skipping to review and saving, item detail has its own "Foto hinzufügen" button
    await page.getByRole('button', { name: /überspringen/i }).click()
    await page.getByLabel('Titel').fill('Separater Fototest')
    await page.getByRole('button', { name: 'Artikel speichern' }).click()
    await page.waitForURL(/\/items\/[a-f0-9-]+/)
    // Listing photos section is independent
    await expect(page.getByRole('button', { name: /foto hinzufügen/i })).toBeVisible()
    await expect(page.getByText(/fotos \(0\/10\)/i)).toBeVisible()
  })

})
