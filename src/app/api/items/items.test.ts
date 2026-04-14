import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { GET, POST } from './route'

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('@/lib/auth', () => ({
  auth: vi.fn(),
}))

vi.mock('@/lib/postgres', () => ({
  db: vi.fn(),
}))

vi.mock('@/lib/storage', () => ({
  getPhotoUrl: vi.fn().mockResolvedValue('https://minio/photo.jpg'),
  photoKey: vi.fn((u: string, i: string, p: string) => `${u}/${i}/${p}.jpg`),
}))

import { auth } from '@/lib/auth'
import { db } from '@/lib/postgres'

const mockAuth = auth as ReturnType<typeof vi.fn>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb = db as any

const FAKE_SESSION = { user: { id: 'user-1', email: 'test@test.com' } }

const FAKE_ROW = {
  id: 'item-1',
  title: 'Test Item',
  description: 'A description',
  category: 'Elektronik',
  condition: 'good',
  tags: ['tag1'],
  price: '12.50',
  price_type: 'VB',
  shipping: 'shipping',
  currency: 'EUR',
  status: 'draft',
  photo_keys: [],
  published_url: null,
  price_suggestion: null,
  created_at: new Date('2026-04-12T00:00:00Z'),
  updated_at: new Date('2026-04-12T00:00:00Z'),
}

beforeEach(() => {
  vi.clearAllMocks()
  // Make mockDb callable as a tagged template
  mockDb.mockImplementation((() => Promise.resolve([])) as any)
})

// ─── GET /api/items ───────────────────────────────────────────────────────────

describe('GET /api/items', () => {
  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const res = await GET()
    expect(res.status).toBe(401)
  })

  it('returns empty list when user has no items', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    mockDb.mockImplementation((() => Promise.resolve([])) as any)
    const res = await GET()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.items).toEqual([])
  })

  it('returns items with coverUrl for authenticated user', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    mockDb.mockImplementation((() => Promise.resolve([FAKE_ROW])) as any)
    const res = await GET()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.items).toHaveLength(1)
    expect(body.items[0].title).toBe('Test Item')
    expect(body.items[0].photoKeys).toEqual([])
  })
})

// ─── POST /api/items ──────────────────────────────────────────────────────────

describe('POST /api/items', () => {
  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const req = new NextRequest('http://localhost/api/items', {
      method: 'POST',
      body: JSON.stringify({ title: 'Test' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(401)
  })

  it('creates an item and returns 201', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    mockDb.mockImplementation((() => Promise.resolve([FAKE_ROW])) as any)
    const req = new NextRequest('http://localhost/api/items', {
      method: 'POST',
      body: JSON.stringify({ title: 'Test Item', description: 'desc' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.title).toBe('Test Item')
  })

  it('returns 400 for invalid input', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    const req = new NextRequest('http://localhost/api/items', {
      method: 'POST',
      body: JSON.stringify({ title: 'x'.repeat(61) }), // exceeds 60 char limit
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(400)
  })
})
