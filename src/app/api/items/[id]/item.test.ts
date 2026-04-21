import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { GET, PUT, DELETE } from './route'

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
vi.mock('@/lib/postgres', () => ({ db: vi.fn() }))
vi.mock('@/lib/storage', () => ({
  getPhotoUrl: vi.fn().mockResolvedValue('https://minio/photo.jpg'),
  deletePhoto: vi.fn().mockResolvedValue(undefined),
  photoKey: vi.fn((u: string, i: string, p: string) => `${u}/${i}/${p}.jpg`),
}))

import { auth } from '@/lib/auth'
import { db } from '@/lib/postgres'

const mockAuth = auth as ReturnType<typeof vi.fn>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb = db as any

const FAKE_SESSION = { user: { id: 'user-1', email: 'test@test.com' } }
const FAKE_ID = 'item-1'
const PARAMS = { params: Promise.resolve({ id: FAKE_ID }) }

const FAKE_ROW = {
  id: FAKE_ID,
  title: 'Test',
  description: '',
  category: '',
  condition: 'good',
  tags: [],
  price: null,
  price_type: 'VB',
  shipping: 'shipping',
  currency: 'EUR',
  status: 'draft',
  photo_keys: [],
  published_url: null,
  price_suggestion: null,
  brand: null,
  size: null,
  color: null,
  vinted_url: null,
  created_at: new Date('2026-04-12T00:00:00Z'),
  updated_at: new Date('2026-04-12T00:00:00Z'),
}

beforeEach(() => {
  vi.clearAllMocks()
  mockDb.mockImplementation((() => Promise.resolve([])) as any)
})

// ─── GET /api/items/[id] ──────────────────────────────────────────────────────

describe('GET /api/items/[id]', () => {
  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`)
    const res = await GET(req, PARAMS)
    expect(res.status).toBe(401)
  })

  it('returns 404 when item does not exist', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    mockDb.mockImplementation((() => Promise.resolve([])) as any)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`)
    const res = await GET(req, PARAMS)
    expect(res.status).toBe(404)
  })

  it('returns item with photoUrls for authenticated owner', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    mockDb.mockImplementation((() => Promise.resolve([FAKE_ROW])) as any)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`)
    const res = await GET(req, PARAMS)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.id).toBe(FAKE_ID)
    expect(body.photoUrls).toEqual([])
  })
})

// ─── PUT /api/items/[id] ──────────────────────────────────────────────────────

describe('PUT /api/items/[id]', () => {
  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`, {
      method: 'PUT',
      body: JSON.stringify({ title: 'New' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await PUT(req, PARAMS)
    expect(res.status).toBe(401)
  })

  it('returns 404 when item is not owned by user', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    mockDb.mockImplementation((() => Promise.resolve([])) as any)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`, {
      method: 'PUT',
      body: JSON.stringify({ title: 'New' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await PUT(req, PARAMS)
    expect(res.status).toBe(404)
  })

  it('updates item for authenticated owner', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    const updatedRow = { ...FAKE_ROW, title: 'Updated' }
    let callCount = 0
    mockDb.mockImplementation((() => {
      callCount++
      // First call: ownership check; second: UPDATE RETURNING
      return Promise.resolve(callCount === 1 ? [FAKE_ROW] : [updatedRow])
    }) as any)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`, {
      method: 'PUT',
      body: JSON.stringify({ title: 'Updated' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await PUT(req, PARAMS)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.title).toBe('Updated')
  })
})

// ─── Vinted fields ────────────────────────────────────────────────────────────

describe('GET /api/items/[id] — Vinted fields', () => {
  it('returns null Vinted fields when not set', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    mockDb.mockImplementation((() => Promise.resolve([FAKE_ROW])) as any)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`)
    const res = await GET(req, PARAMS)
    const body = await res.json()
    expect(body.brand).toBeNull()
    expect(body.size).toBeNull()
    expect(body.color).toBeNull()
    expect(body.vintedUrl).toBeNull()
  })

  it('returns populated Vinted fields when set', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    const rowWithVinted = {
      ...FAKE_ROW,
      brand: 'Nike',
      size: 'M',
      color: 'Schwarz',
      vinted_url: 'https://www.vinted.de/items/123',
    }
    mockDb.mockImplementation((() => Promise.resolve([rowWithVinted])) as any)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`)
    const res = await GET(req, PARAMS)
    const body = await res.json()
    expect(body.brand).toBe('Nike')
    expect(body.size).toBe('M')
    expect(body.color).toBe('Schwarz')
    expect(body.vintedUrl).toBe('https://www.vinted.de/items/123')
  })
})

describe('PUT /api/items/[id] — Vinted fields', () => {
  it('accepts and returns Vinted-specific fields', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    const updatedRow = {
      ...FAKE_ROW,
      brand: 'Zara',
      size: 'S',
      color: 'Rot',
      vinted_url: 'https://www.vinted.de/items/456',
    }
    let callCount = 0
    mockDb.mockImplementation((() => {
      callCount++
      return Promise.resolve(callCount === 1 ? [FAKE_ROW] : [updatedRow])
    }) as any)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`, {
      method: 'PUT',
      body: JSON.stringify({ brand: 'Zara', size: 'S', color: 'Rot', vintedUrl: 'https://www.vinted.de/items/456' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await PUT(req, PARAMS)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.brand).toBe('Zara')
    expect(body.size).toBe('S')
    expect(body.color).toBe('Rot')
    expect(body.vintedUrl).toBe('https://www.vinted.de/items/456')
  })

  it('accepts null Vinted fields (clearing them)', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    let callCount = 0
    mockDb.mockImplementation((() => {
      callCount++
      return Promise.resolve(callCount === 1 ? [{ ...FAKE_ROW, brand: 'Nike' }] : [FAKE_ROW])
    }) as any)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`, {
      method: 'PUT',
      body: JSON.stringify({ brand: null, vintedUrl: null }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await PUT(req, PARAMS)
    expect(res.status).toBe(200)
  })
})

// ─── DELETE /api/items/[id] ───────────────────────────────────────────────────

describe('DELETE /api/items/[id]', () => {
  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`, { method: 'DELETE' })
    const res = await DELETE(req, PARAMS)
    expect(res.status).toBe(401)
  })

  it('returns 404 when item is not owned by user', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    mockDb.mockImplementation((() => Promise.resolve([])) as any)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`, { method: 'DELETE' })
    const res = await DELETE(req, PARAMS)
    expect(res.status).toBe(404)
  })

  it('deletes item and returns 204 for owner', async () => {
    mockAuth.mockResolvedValue(FAKE_SESSION)
    mockDb.mockImplementation((() => Promise.resolve([FAKE_ROW])) as any)
    const req = new NextRequest(`http://localhost/api/items/${FAKE_ID}`, { method: 'DELETE' })
    const res = await DELETE(req, PARAMS)
    expect(res.status).toBe(204)
  })
})
