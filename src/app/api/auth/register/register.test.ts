import { describe, it, expect, vi, beforeEach } from 'vitest'
import { POST } from './route'
import { NextRequest } from 'next/server'

// Mock the db module
vi.mock('@/lib/postgres', () => ({
  db: vi.fn(),
}))

// Mock bcryptjs
vi.mock('bcryptjs', () => ({
  default: {
    hash: vi.fn().mockResolvedValue('hashed_password'),
  },
}))

import { db } from '@/lib/postgres'

const mockDb = db as unknown as ReturnType<typeof vi.fn>

function makeRequest(body: unknown) {
  return new NextRequest('http://localhost/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/auth/register', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 201 on valid registration', async () => {
    // First call: check existing → empty. Second call: insert.
    mockDb
      .mockResolvedValueOnce([]) // no existing user
      .mockResolvedValueOnce([]) // insert succeeds

    const req = makeRequest({ email: 'test@example.com', password: 'password123' })
    const res = await POST(req)

    expect(res.status).toBe(201)
    const data = await res.json()
    expect(data.success).toBe(true)
  })

  it('returns 409 when email already exists', async () => {
    mockDb.mockResolvedValueOnce([{ id: 'existing-id' }])

    const req = makeRequest({ email: 'existing@example.com', password: 'password123' })
    const res = await POST(req)

    expect(res.status).toBe(409)
  })

  it('returns 400 for invalid email', async () => {
    const req = makeRequest({ email: 'not-an-email', password: 'password123' })
    const res = await POST(req)

    expect(res.status).toBe(400)
  })

  it('returns 400 for password shorter than 8 characters', async () => {
    const req = makeRequest({ email: 'test@example.com', password: 'short' })
    const res = await POST(req)

    expect(res.status).toBe(400)
  })

  it('returns 400 for missing body fields', async () => {
    const req = makeRequest({ email: 'test@example.com' })
    const res = await POST(req)

    expect(res.status).toBe(400)
  })
})
