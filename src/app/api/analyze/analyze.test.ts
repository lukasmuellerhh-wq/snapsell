import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// ─── Mocks ────────────────────────────────────────────────────────────────────

// vi.hoisted runs before vi.mock hoisting, so mockCreate is available in the factory
const mockCreate = vi.hoisted(() => vi.fn())
const mockAuth = vi.hoisted(() => vi.fn())

vi.mock('@anthropic-ai/sdk', () => {
  const Anthropic = function () { return { messages: { create: mockCreate } } }
  return { default: Anthropic }
})

vi.mock('@/lib/auth', () => ({ auth: mockAuth }))

import { POST } from './route'

const FAKE_SESSION = { user: { id: 'user-1', email: 'test@test.com' } }

const VALID_JSON_RESPONSE = JSON.stringify({
  title: 'iPhone 13 Pro 256GB',
  description: 'Sehr gut erhaltenes iPhone 13 Pro in Space Grau. Keine Kratzer.',
  category: 'Elektronik',
  condition: 'like-new',
  tags: ['iPhone', 'Apple', 'Smartphone'],
  confidence: 'high',
})

function makeRequest(files: File[]): NextRequest {
  const req = new NextRequest('http://localhost/api/analyze', { method: 'POST' })
  // Mock formData() to avoid undici multipart serialization issues in jsdom
  req.formData = vi.fn().mockResolvedValue({
    getAll: (key: string) => (key === 'images' ? files : []),
    get: (_key: string) => null,
  } as unknown as FormData)
  return req
}

function makeJpeg(name = 'test.jpg'): File {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
  return new File([bytes], name, { type: 'image/jpeg' })
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.ANTHROPIC_API_KEY = 'test-key'
  // Default: authenticated
  mockAuth.mockResolvedValue(FAKE_SESSION)
})

afterEach(() => {
  delete process.env.ANTHROPIC_API_KEY
})

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('POST /api/analyze', () => {
  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const req = makeRequest([makeJpeg()])
    const res = await POST(req)
    expect(res.status).toBe(401)
  })

  it('returns 503 when ANTHROPIC_API_KEY is missing', async () => {
    delete process.env.ANTHROPIC_API_KEY
    const req = makeRequest([makeJpeg()])
    const res = await POST(req)
    expect(res.status).toBe(503)
  })

  it('returns 415 when an unsupported file type is provided', async () => {
    const pdf = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'doc.pdf', { type: 'application/pdf' })
    const req = makeRequest([pdf])
    const res = await POST(req)
    expect(res.status).toBe(415)
  })

  it('returns 400 when no images are provided', async () => {
    const req = makeRequest([])
    const res = await POST(req)
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toMatch(/no images/i)
  })

  it('returns parsed JSON from Claude on success', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: VALID_JSON_RESPONSE }],
    })
    const req = makeRequest([makeJpeg()])
    const res = await POST(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.title).toBe('iPhone 13 Pro 256GB')
    expect(body.condition).toBe('like-new')
    expect(body.tags).toEqual(['iPhone', 'Apple', 'Smartphone'])
  })

  it('strips markdown fences from Claude response before parsing', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: '```json\n' + VALID_JSON_RESPONSE + '\n```' }],
    })
    const req = makeRequest([makeJpeg()])
    const res = await POST(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.title).toBe('iPhone 13 Pro 256GB')
  })

  it('returns 422 when Claude returns non-JSON text', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: 'I cannot identify this item.' }],
    })
    const req = makeRequest([makeJpeg()])
    const res = await POST(req)
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.error).toMatch(/parse/i)
  })

  it('returns 500 when Claude API throws', async () => {
    mockCreate.mockRejectedValue(new Error('API connection error'))
    const req = makeRequest([makeJpeg()])
    const res = await POST(req)
    expect(res.status).toBe(500)
  })

  it('only sends the first 3 images when more are provided', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: VALID_JSON_RESPONSE }],
    })
    const files = [makeJpeg('a.jpg'), makeJpeg('b.jpg'), makeJpeg('c.jpg'), makeJpeg('d.jpg')]
    const req = makeRequest(files)
    await POST(req)
    const callArgs = mockCreate.mock.calls[0][0]
    // content = 3 image blocks + 1 text block = 4 items total
    const imageBlocks = callArgs.messages[0].content.filter(
      (c: { type: string }) => c.type === 'image'
    )
    expect(imageBlocks).toHaveLength(3)
  })

  it('uses claude-haiku-4-5-20251001 model', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: VALID_JSON_RESPONSE }],
    })
    const req = makeRequest([makeJpeg()])
    await POST(req)
    expect(mockCreate.mock.calls[0][0].model).toBe('claude-haiku-4-5-20251001')
  })

  it('includes seller hints in the Claude prompt when provided', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: VALID_JSON_RESPONSE }],
    })
    const req = new NextRequest('http://localhost/api/analyze', { method: 'POST' })
    req.formData = vi.fn().mockResolvedValue({
      getAll: (key: string) => (key === 'images' ? [makeJpeg()] : []),
      get: (key: string) => (key === 'hints' ? 'Kleiner Kratzer, Originalverpackung' : null),
    } as unknown as FormData)
    await POST(req)
    const promptText = mockCreate.mock.calls[0][0].messages[0].content.find(
      (c: { type: string }) => c.type === 'text'
    )?.text
    expect(promptText).toContain('Kleiner Kratzer, Originalverpackung')
  })

  it('omits hints section when hints field is empty', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: VALID_JSON_RESPONSE }],
    })
    const req = new NextRequest('http://localhost/api/analyze', { method: 'POST' })
    req.formData = vi.fn().mockResolvedValue({
      getAll: (key: string) => (key === 'images' ? [makeJpeg()] : []),
      get: (_key: string) => '   ', // whitespace-only → trimmed to empty
    } as unknown as FormData)
    await POST(req)
    const promptText = mockCreate.mock.calls[0][0].messages[0].content.find(
      (c: { type: string }) => c.type === 'text'
    )?.text
    expect(promptText).not.toContain('Zusätzliche Hinweise')
  })
})
