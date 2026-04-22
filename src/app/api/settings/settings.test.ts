import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GET, PUT } from './route'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth', () => ({
  auth: vi.fn(),
}))

vi.mock('@/lib/postgres', () => ({
  db: vi.fn(),
}))

import { auth } from '@/lib/auth'
import { db } from '@/lib/postgres'

const mockAuth = auth as ReturnType<typeof vi.fn>
const mockDb = db as unknown as ReturnType<typeof vi.fn>

function makeRequest(body?: unknown) {
  return new NextRequest('http://localhost/api/settings', {
    method: body ? 'PUT' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
}

const authedSession = { user: { id: 'user-123', email: 'test@example.com' } }

describe('GET /api/settings', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const res = await GET()
    expect(res.status).toBe(401)
  })

  it('returns empty settings when none saved', async () => {
    mockAuth.mockResolvedValue(authedSession)
    mockDb.mockResolvedValueOnce([])

    const res = await GET()
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.postcode).toBe('')
  })

  it('returns saved settings', async () => {
    mockAuth.mockResolvedValue(authedSession)
    mockDb.mockResolvedValueOnce([{ postcode: '10115', city: 'Berlin', ka_email: 'ka@test.de', ka_password_encrypted: null, ka_iv: null }])

    const res = await GET()
    const data = await res.json()
    expect(data.postcode).toBe('10115')
    expect(data.city).toBe('Berlin')
  })
})

describe('PUT /api/settings', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const req = makeRequest({ postcode: '10115', city: 'Berlin' })
    const res = await PUT(req)
    expect(res.status).toBe(401)
  })

  it('returns 200 on valid update', async () => {
    mockAuth.mockResolvedValue(authedSession)
    mockDb.mockResolvedValueOnce([])

    const req = makeRequest({ postcode: '10115', city: 'Berlin', kaEmail: '' })
    const res = await PUT(req)
    expect(res.status).toBe(200)
  })

  it('returns 400 for invalid KA email', async () => {
    mockAuth.mockResolvedValue(authedSession)

    const req = makeRequest({ kaEmail: 'not-valid' })
    const res = await PUT(req)
    expect(res.status).toBe(400)
  })

  it('returns 200 with KA credentials', async () => {
    mockAuth.mockResolvedValue(authedSession)
    mockDb.mockResolvedValueOnce([])

    const req = makeRequest({ kaEmail: 'ka@test.de', kaPassword: 'secret123' })
    const res = await PUT(req)
    expect(res.status).toBe(200)
  })
})
