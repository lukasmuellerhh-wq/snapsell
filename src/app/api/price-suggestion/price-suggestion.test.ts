import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockCreate = vi.hoisted(() => vi.fn())
const mockAuth = vi.hoisted(() => vi.fn())

vi.mock('@anthropic-ai/sdk', () => {
  const Anthropic = function () { return { messages: { create: mockCreate } } }
  return { default: Anthropic }
})

vi.mock('@/lib/auth', () => ({ auth: mockAuth }))

import { POST } from './route'

const FAKE_SESSION = { user: { id: 'user-1', email: 'test@test.com' } }

const VALID_PRICE_RESPONSE = JSON.stringify({
  suggestedPrice: 25,
  min: 15,
  max: 40,
  sourceCount: 8,
  rationale: 'Basierend auf 8 ähnlichen Anzeigen auf Kleinanzeigen.de.',
})

const NO_RESULTS_RESPONSE = JSON.stringify({
  suggestedPrice: null,
  min: null,
  max: null,
  sourceCount: 0,
  rationale: 'Keine vergleichbaren Anzeigen gefunden.',
})

function makeRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/price-suggestion', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.ANTHROPIC_API_KEY = 'test-key'
  mockAuth.mockResolvedValue(FAKE_SESSION)
})

afterEach(() => {
  delete process.env.ANTHROPIC_API_KEY
})

// ─── Authentication ───────────────────────────────────────────────────────────

describe('POST /api/price-suggestion — auth', () => {
  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const req = makeRequest({ title: 'iPhone 13' })
    const res = await POST(req)
    expect(res.status).toBe(401)
  })
})

// ─── Input validation ─────────────────────────────────────────────────────────

describe('POST /api/price-suggestion — validation', () => {
  it('returns 503 when ANTHROPIC_API_KEY is missing', async () => {
    delete process.env.ANTHROPIC_API_KEY
    const req = makeRequest({ title: 'iPhone 13' })
    const res = await POST(req)
    expect(res.status).toBe(503)
  })

  it('returns 400 when title is missing', async () => {
    const req = makeRequest({ category: 'Elektronik' })
    const res = await POST(req)
    expect(res.status).toBe(400)
  })

  it('returns 400 when title is empty string', async () => {
    const req = makeRequest({ title: '' })
    const res = await POST(req)
    expect(res.status).toBe(400)
  })

  it('returns 400 for invalid JSON body', async () => {
    const req = new NextRequest('http://localhost/api/price-suggestion', {
      method: 'POST',
      body: 'not json',
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(400)
  })

  it('returns 400 when title exceeds 200 characters', async () => {
    const req = makeRequest({ title: 'x'.repeat(201) })
    const res = await POST(req)
    expect(res.status).toBe(400)
  })
})

// ─── Happy path ───────────────────────────────────────────────────────────────

describe('POST /api/price-suggestion — happy path', () => {
  it('returns structured price result with all fields', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: VALID_PRICE_RESPONSE }],
    })
    const req = makeRequest({ title: 'iPhone 13 Pro', category: 'Elektronik', condition: 'good' })
    const res = await POST(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.suggestedPrice).toBe(25)
    expect(body.min).toBe(15)
    expect(body.max).toBe(40)
    expect(body.sourceCount).toBe(8)
    expect(body.rationale).toBeTypeOf('string')
  })

  it('returns result when category and condition are omitted', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: VALID_PRICE_RESPONSE }],
    })
    const req = makeRequest({ title: 'iPhone 13 Pro' })
    const res = await POST(req)
    expect(res.status).toBe(200)
  })

  it('returns null suggestedPrice when no listings found', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: NO_RESULTS_RESPONSE }],
    })
    const req = makeRequest({ title: 'Sehr seltener Artikel' })
    const res = await POST(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.suggestedPrice).toBeNull()
    expect(body.sourceCount).toBe(0)
  })

  it('strips markdown fences from Claude response before parsing', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: '```json\n' + VALID_PRICE_RESPONSE + '\n```' }],
    })
    const req = makeRequest({ title: 'iPhone 13 Pro' })
    const res = await POST(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.suggestedPrice).toBe(25)
  })
})

// ─── Price clamping ───────────────────────────────────────────────────────────

describe('POST /api/price-suggestion — price clamping', () => {
  it('clamps suggestedPrice to minimum €1', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify({ suggestedPrice: 0, min: 0, max: 5, sourceCount: 2, rationale: 'Test' }) }],
    })
    const req = makeRequest({ title: 'Günstig Artikel' })
    const res = await POST(req)
    const body = await res.json()
    expect(body.suggestedPrice).toBeGreaterThanOrEqual(1)
    expect(body.min).toBeGreaterThanOrEqual(1)
  })

  it('does not clamp when suggestedPrice is null (no results)', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: NO_RESULTS_RESPONSE }],
    })
    const req = makeRequest({ title: 'Test' })
    const res = await POST(req)
    const body = await res.json()
    expect(body.suggestedPrice).toBeNull()
  })
})

// ─── Error handling ───────────────────────────────────────────────────────────

describe('POST /api/price-suggestion — error handling', () => {
  it('returns 500 when Claude API throws', async () => {
    mockCreate.mockRejectedValue(new Error('Network error'))
    const req = makeRequest({ title: 'iPhone 13 Pro' })
    const res = await POST(req)
    expect(res.status).toBe(500)
  })
})
