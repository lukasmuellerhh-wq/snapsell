import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
vi.mock('@/lib/postgres', () => ({ db: vi.fn() }))
vi.mock('@/lib/storage', () => ({
  photoKey: vi.fn((userId: string, itemId: string, photoId: string) => `${userId}/${itemId}/${photoId}.jpg`),
}))

import { GET, POST, DELETE, OPTIONS } from './route'
import { auth } from '@/lib/auth'
import { db } from '@/lib/postgres'

const mockAuth = auth as ReturnType<typeof vi.fn>
const mockDb = db as unknown as ReturnType<typeof vi.fn>

const SESSION = { user: { id: 'user-abc', email: 'test@example.com' } }
const TOKEN = 'valid-token-64chars'
const ITEM_ID = 'item-uuid-1234'

function getReq(token?: string, queryToken?: string) {
  const url = queryToken
    ? `http://localhost/api/extension/draft?token=${queryToken}`
    : 'http://localhost/api/extension/draft'
  return new NextRequest(url, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
}

function postReq(body: unknown) {
  return new NextRequest('http://localhost/api/extension/draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function deleteReq(token?: string) {
  return new NextRequest('http://localhost/api/extension/draft', {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mockAuth.mockResolvedValue(SESSION)
})

// ─── GET ──────────────────────────────────────────────────────────────────────

describe('GET /api/extension/draft', () => {
  it('returns 401 when no token provided', async () => {
    const res = await GET(getReq())
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.error).toBe('Missing token')
  })

  it('returns 401 when token is invalid', async () => {
    mockDb.mockResolvedValueOnce([]) // no rows → invalid token
    const res = await GET(getReq('bad-token'))
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.error).toBe('Invalid token')
  })

  it('returns pending:false when no draft item set', async () => {
    mockDb.mockResolvedValueOnce([{ user_id: 'user-abc', extension_draft_item_id: null, postcode: null }])
    const res = await GET(getReq(TOKEN))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.pending).toBe(false)
  })

  it('returns pending item data when draft is set', async () => {
    mockDb.mockResolvedValueOnce([{
      user_id: 'user-abc',
      extension_draft_item_id: ITEM_ID,
      postcode: '10115',
      item_id: ITEM_ID,
      title: 'Test Artikel',
      description: 'Beschreibung',
      price: '29.99',
      price_type: 'VB',
      condition: 'good',
      category: 'Elektronik',
      shipping: 'shipping',
      photo_keys: ['photo-1', 'photo-2'],
    }])
    const res = await GET(getReq(TOKEN))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.pending).toBe(true)
    expect(body.item.title).toBe('Test Artikel')
    expect(body.item.price).toBe(29.99)
    expect(body.item.photoUrls).toHaveLength(2)
    expect(body.item.photoUrls[0]).toContain('/api/photos?key=')
  })

  it('accepts token via query param', async () => {
    mockDb.mockResolvedValueOnce([{ user_id: 'user-abc', extension_draft_item_id: null, postcode: null }])
    const res = await GET(getReq(undefined, TOKEN))
    expect(res.status).toBe(200)
  })

  it('returns CORS headers', async () => {
    mockDb.mockResolvedValueOnce([{ user_id: 'user-abc', extension_draft_item_id: null, postcode: null }])
    const res = await GET(getReq(TOKEN))
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })

  it('returns photoUrls as empty array when photo_keys is null', async () => {
    mockDb.mockResolvedValueOnce([{
      user_id: 'user-abc',
      extension_draft_item_id: ITEM_ID,
      postcode: null,
      item_id: ITEM_ID,
      title: 'Ohne Fotos',
      description: '',
      price: '10',
      price_type: 'VB',
      condition: 'good',
      category: 'Sonstiges',
      shipping: 'shipping',
      photo_keys: null,
    }])
    const res = await GET(getReq(TOKEN))
    const body = await res.json()
    expect(body.item.photoUrls).toEqual([])
  })
})

// ─── POST ─────────────────────────────────────────────────────────────────────

describe('POST /api/extension/draft', () => {
  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const res = await POST(postReq({ itemId: ITEM_ID }))
    expect(res.status).toBe(401)
  })

  it('returns 400 when itemId is missing', async () => {
    const res = await POST(postReq({}))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Missing itemId')
  })

  it('returns 400 for invalid JSON', async () => {
    const req = new NextRequest('http://localhost/api/extension/draft', {
      method: 'POST',
      body: 'not-json',
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(400)
  })

  it('returns 404 when item does not belong to user', async () => {
    mockDb.mockResolvedValueOnce([]) // ownership check fails
    const res = await POST(postReq({ itemId: 'other-user-item' }))
    expect(res.status).toBe(404)
  })

  it('sets draft and returns success', async () => {
    mockDb.mockResolvedValueOnce([{ id: ITEM_ID }]) // ownership check
    mockDb.mockResolvedValueOnce([])                 // UPDATE
    const res = await POST(postReq({ itemId: ITEM_ID }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.success).toBe(true)
  })
})

// ─── DELETE ───────────────────────────────────────────────────────────────────

describe('DELETE /api/extension/draft', () => {
  it('returns 401 when no token provided', async () => {
    const res = await DELETE(deleteReq())
    expect(res.status).toBe(401)
  })

  it('clears draft and returns success', async () => {
    mockDb.mockResolvedValueOnce([]) // UPDATE
    const res = await DELETE(deleteReq(TOKEN))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.success).toBe(true)
  })

  it('returns CORS headers', async () => {
    mockDb.mockResolvedValueOnce([])
    const res = await DELETE(deleteReq(TOKEN))
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })
})

// ─── OPTIONS ──────────────────────────────────────────────────────────────────

describe('OPTIONS /api/extension/draft', () => {
  it('returns 204 with CORS headers for preflight', async () => {
    const res = await OPTIONS()
    expect(res.status).toBe(204)
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('GET')
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })
})
