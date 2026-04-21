import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { GET, POST } from './route'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
vi.mock('@/lib/storage', () => ({
  getPhotoUrlInternal: vi.fn().mockResolvedValue('http://minio:9000/photo.jpg'),
  photoKey: vi.fn((u: string, i: string, p: string) => `${u}/${i}/${p}.jpg`),
}))
vi.mock('@/lib/logger', () => ({ log: vi.fn() }))

import { auth } from '@/lib/auth'
const mockAuth = auth as ReturnType<typeof vi.fn>

const authedSession = { user: { id: 'user-123', email: 'test@example.com' } }

function makePostRequest(body: unknown) {
  return new NextRequest('http://localhost/api/publish/vinted', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function makeGetRequest(jobId?: string) {
  const url = jobId
    ? `http://localhost/api/publish/vinted?jobId=${jobId}`
    : 'http://localhost/api/publish/vinted'
  return new NextRequest(url, { method: 'GET' })
}

describe('POST /api/publish/vinted', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const req = makePostRequest({ item: { title: 'Test' }, credentials: {} })
    const res = await POST(req)
    expect(res.status).toBe(401)
  })

  it('returns 503 when KA_AUTOMATION_URL is not configured', async () => {
    mockAuth.mockResolvedValue(authedSession)
    const savedEnv = process.env.KA_AUTOMATION_URL
    delete process.env.KA_AUTOMATION_URL

    const req = makePostRequest({
      item: { id: 'item-1', title: 'T-Shirt', description: 'Nice', price: 10, photoKeys: [] },
      credentials: { email: 'a@a.de', password: 'pw' },
    })
    const res = await POST(req)
    const data = await res.json()

    expect(res.status).toBe(503)
    expect(data.fallback).toBe(true)

    process.env.KA_AUTOMATION_URL = savedEnv
  })

  it('returns 400 for invalid JSON body', async () => {
    mockAuth.mockResolvedValue(authedSession)
    const req = new NextRequest('http://localhost/api/publish/vinted', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not-json',
    })
    const res = await POST(req)
    expect(res.status).toBe(400)
  })

  it('caps photoKeys at 20 items when forwarding to automation service', async () => {
    mockAuth.mockResolvedValue(authedSession)
    process.env.KA_AUTOMATION_URL = 'http://localhost:4000'

    const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ jobId: 'job-abc' }), { status: 200 })
    )

    const photoKeys = Array.from({ length: 25 }, (_, i) => `photo-${i}`)
    const req = makePostRequest({
      item: { id: 'item-1', title: 'T-Shirt', description: 'desc', price: 10, photoKeys },
      credentials: { email: 'a@a.de', password: 'pw' },
    })

    const res = await POST(req)
    expect(res.status).toBe(200)

    const callBody = JSON.parse(fetchSpy.mock.calls[0][1]?.body as string)
    expect(callBody.item.photoUrls).toHaveLength(20)
    expect(callBody.item.photoKeys).toBeUndefined()

    fetchSpy.mockRestore()
    delete process.env.KA_AUTOMATION_URL
  })
})

describe('GET /api/publish/vinted', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null)
    const res = await GET(makeGetRequest('job-123'))
    expect(res.status).toBe(401)
  })

  it('returns 400 when jobId is missing', async () => {
    mockAuth.mockResolvedValue(authedSession)
    const res = await GET(makeGetRequest())
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.error).toMatch(/jobId/)
  })

  it('returns 503 when KA_AUTOMATION_URL is not configured', async () => {
    mockAuth.mockResolvedValue(authedSession)
    const savedEnv = process.env.KA_AUTOMATION_URL
    delete process.env.KA_AUTOMATION_URL

    const res = await GET(makeGetRequest('job-123'))
    expect(res.status).toBe(503)

    process.env.KA_AUTOMATION_URL = savedEnv
  })

  it('polls job status from automation service', async () => {
    mockAuth.mockResolvedValue(authedSession)
    process.env.KA_AUTOMATION_URL = 'http://localhost:4000'

    const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ jobId: 'job-123', status: 'done', listingUrl: 'https://vinted.de/items/123' }), { status: 200 })
    )

    const res = await GET(makeGetRequest('job-123'))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.status).toBe('done')
    expect(data.listingUrl).toBe('https://vinted.de/items/123')

    fetchSpy.mockRestore()
    delete process.env.KA_AUTOMATION_URL
  })
})
