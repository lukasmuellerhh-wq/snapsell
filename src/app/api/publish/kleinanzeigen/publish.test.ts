import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockAuth = vi.hoisted(() => vi.fn())
vi.mock('@/lib/auth', () => ({ auth: mockAuth }))

import { POST, GET } from './route'

const FAKE_SESSION = { user: { id: 'user-1', email: 'test@test.com' } }

function makePostRequest(body: unknown = {}) {
  return new NextRequest('http://localhost/api/publish/kleinanzeigen', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  })
}

function makeGetRequest(jobId?: string) {
  const url = jobId
    ? `http://localhost/api/publish/kleinanzeigen?jobId=${jobId}`
    : 'http://localhost/api/publish/kleinanzeigen'
  return new NextRequest(url, { method: 'GET' })
}

beforeEach(() => {
  vi.clearAllMocks()
  mockAuth.mockResolvedValue(FAKE_SESSION)
  delete process.env.KA_AUTOMATION_URL
})

afterEach(() => {
  delete process.env.KA_AUTOMATION_URL
})

// ─── Authentication ───────────────────────────────────────────────────────────

describe('POST /api/publish/kleinanzeigen — auth', () => {
  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const req = makePostRequest({ item: { title: 'Test' } })
    const res = await POST(req)
    expect(res.status).toBe(401)
  })
})

describe('GET /api/publish/kleinanzeigen — auth', () => {
  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const req = makeGetRequest('some-job-id')
    const res = await GET(req)
    expect(res.status).toBe(401)
  })
})

// ─── Input validation ─────────────────────────────────────────────────────────

describe('POST /api/publish/kleinanzeigen — validation', () => {
  it('returns 400 for invalid JSON body', async () => {
    const req = new NextRequest('http://localhost/api/publish/kleinanzeigen', {
      method: 'POST',
      body: 'not json',
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(400)
  })

  it('returns 503 when KA_AUTOMATION_URL is not configured', async () => {
    const req = makePostRequest({ item: { title: 'Test' } })
    const res = await POST(req)
    expect(res.status).toBe(503)
    const body = await res.json()
    expect(body.fallback).toBe(true)
  })
})

describe('GET /api/publish/kleinanzeigen — validation', () => {
  it('returns 400 when jobId is missing', async () => {
    const req = makeGetRequest()
    const res = await GET(req)
    expect(res.status).toBe(400)
  })

  it('returns 503 when KA_AUTOMATION_URL is not configured', async () => {
    const req = makeGetRequest('some-job-id')
    const res = await GET(req)
    expect(res.status).toBe(503)
  })
})

// ─── Service unavailable (automation service down) ────────────────────────────

describe('POST /api/publish/kleinanzeigen — service unreachable', () => {
  it('returns 503 with fallback:true when automation service is unreachable', async () => {
    process.env.KA_AUTOMATION_URL = 'http://localhost:9999'
    const req = makePostRequest({ item: { title: 'Test' } })
    const res = await POST(req)
    expect(res.status).toBe(503)
    const body = await res.json()
    expect(body.fallback).toBe(true)
  })
})
