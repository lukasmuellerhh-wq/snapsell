import { test, expect } from '@playwright/test'

// ─── Route protection ─────────────────────────────────────────────────────────

test('unauthenticated visit to / redirects to /login', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/login/)
})

test('unauthenticated visit to /settings redirects to /login', async ({ page }) => {
  await page.goto('/settings')
  await expect(page).toHaveURL(/\/login/)
})

test('unauthenticated visit to /items/new redirects to /login', async ({ page }) => {
  await page.goto('/items/new')
  await expect(page).toHaveURL(/\/login/)
})

// ─── Login page rendering ─────────────────────────────────────────────────────

test('login page renders all expected elements', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'SnapSell' })).toBeVisible()
  await expect(page.getByLabel('E-Mail-Adresse')).toBeVisible()
  await expect(page.getByLabel('Passwort')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Anmelden' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Registrieren' })).toBeVisible()
})

test('login page link navigates to signup page', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('link', { name: 'Registrieren' }).click()
  await expect(page).toHaveURL(/\/signup/)
})

// ─── Sign-up page rendering ───────────────────────────────────────────────────

test('signup page renders all expected elements', async ({ page }) => {
  await page.goto('/signup')
  await expect(page.getByRole('heading', { name: 'SnapSell' })).toBeVisible()
  await expect(page.getByLabel('E-Mail-Adresse')).toBeVisible()
  await expect(page.getByLabel('Passwort', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Passwort bestätigen')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Registrieren' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Anmelden' })).toBeVisible()
})

test('signup page link navigates to login page', async ({ page }) => {
  await page.goto('/signup')
  await page.getByRole('link', { name: 'Anmelden' }).click()
  await expect(page).toHaveURL(/\/login/)
})

// ─── Login form validation ────────────────────────────────────────────────────

test('login shows error for invalid email format', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('E-Mail-Adresse').fill('not-an-email')
  await page.getByLabel('Passwort').fill('password123')
  await page.getByRole('button', { name: 'Anmelden' }).click()
  await expect(page.getByText('Ungültige E-Mail-Adresse')).toBeVisible()
})

test('login shows error for empty password', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('E-Mail-Adresse').fill('test@example.com')
  await page.getByRole('button', { name: 'Anmelden' }).click()
  await expect(page.getByText('Passwort eingeben')).toBeVisible()
})

// ─── Sign-up form validation ──────────────────────────────────────────────────

test('signup shows error for invalid email format', async ({ page }) => {
  await page.goto('/signup')
  await page.getByLabel('E-Mail-Adresse').fill('not-an-email')
  await page.getByLabel('Passwort', { exact: true }).fill('password123')
  await page.getByLabel('Passwort bestätigen').fill('password123')
  await page.getByRole('button', { name: 'Registrieren' }).click()
  await expect(page.getByText('Ungültige E-Mail-Adresse')).toBeVisible()
})

test('signup shows error for password shorter than 8 characters', async ({ page }) => {
  await page.goto('/signup')
  await page.getByLabel('E-Mail-Adresse').fill('test@example.com')
  await page.getByLabel('Passwort', { exact: true }).fill('short')
  await page.getByLabel('Passwort bestätigen').fill('short')
  await page.getByRole('button', { name: 'Registrieren' }).click()
  await expect(page.getByText('Passwort muss mindestens 8 Zeichen haben')).toBeVisible()
})

test('signup shows error when passwords do not match', async ({ page }) => {
  await page.goto('/signup')
  await page.getByLabel('E-Mail-Adresse').fill('test@example.com')
  await page.getByLabel('Passwort', { exact: true }).fill('password123')
  await page.getByLabel('Passwort bestätigen').fill('different456')
  await page.getByRole('button', { name: 'Registrieren' }).click()
  await expect(page.getByText('Passwörter stimmen nicht überein')).toBeVisible()
})

test('signup password placeholder text shows minimum length hint', async ({ page }) => {
  await page.goto('/signup')
  const passwordInput = page.getByLabel('Passwort', { exact: true })
  await expect(passwordInput).toHaveAttribute('placeholder', 'Mindestens 8 Zeichen')
})

// ─── /login and /signup are not themselves protected (no redirect loop) ───────

test('/login is publicly accessible without redirect loop', async ({ page }) => {
  await page.goto('/login')
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByRole('heading', { name: 'SnapSell' })).toBeVisible()
})

test('/signup is publicly accessible without redirect loop', async ({ page }) => {
  await page.goto('/signup')
  await expect(page).toHaveURL(/\/signup/)
  await expect(page.getByRole('heading', { name: 'SnapSell' })).toBeVisible()
})
