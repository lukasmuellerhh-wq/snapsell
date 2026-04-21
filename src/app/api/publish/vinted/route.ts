import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { getPhotoUrlInternal, photoKey } from '@/lib/storage'
import { log } from '@/lib/logger'

/**
 * Vinted Publishing API
 *
 * POST /api/publish/vinted
 *   Forwards the publish job to the ka-automation microservice (/vinted-jobs).
 *   Returns a jobId immediately; the client polls for status.
 *
 * GET /api/publish/vinted?jobId=xxx
 *   Polls job status from the automation service.
 */

const KA_SERVICE_URL = process.env.KA_AUTOMATION_URL || 'http://localhost:4000'

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!process.env.KA_AUTOMATION_URL) {
    return NextResponse.json(
      {
        error: 'KA_AUTOMATION_URL not configured',
        message: 'The automation service is not running. Set KA_AUTOMATION_URL in .env.local.',
        fallback: true,
      },
      { status: 503 },
    )
  }

  // Convert photoKeys → presigned MinIO URLs signed for Docker-internal hostname
  const userId = session.user?.id as string
  const payload = body as Record<string, unknown>
  const item = payload.item as Record<string, unknown> | undefined

  if (item && Array.isArray(item.photoKeys) && item.photoKeys.length > 0) {
    const itemId = item.id as string
    const keys = (item.photoKeys as string[]).slice(0, 20) // Vinted max 20 photos
    item.photoUrls = await Promise.all(
      keys.map((photoId) => getPhotoUrlInternal(photoKey(userId, itemId, photoId)))
    )
    delete item.photoKeys
  }

  const itemId = item?.id as string | undefined
  log('vinted.publish.started', { itemId, userId })

  try {
    const res = await fetch(`${KA_SERVICE_URL}/vinted-jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    })

    if (!res.ok) {
      const error = await res.text()
      log('vinted.publish.failed', { itemId, userId, error }, 'error')
      return NextResponse.json({ error: `Automation service error: ${error}` }, { status: res.status })
    }

    const data = await res.json()
    log('vinted.publish.queued', { itemId, userId, jobId: data.jobId })
    return NextResponse.json(data)
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    log('vinted.publish.failed', { itemId, userId, error }, 'error')
    return NextResponse.json(
      { error: 'Could not reach automation service', fallback: true },
      { status: 503 },
    )
  }
}

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const jobId = req.nextUrl.searchParams.get('jobId')
  if (!jobId) return NextResponse.json({ error: 'Missing jobId' }, { status: 400 })

  if (!process.env.KA_AUTOMATION_URL) {
    return NextResponse.json({ status: 'failed', error: 'KA_AUTOMATION_URL not configured' }, { status: 503 })
  }

  try {
    const res = await fetch(`${KA_SERVICE_URL}/vinted-jobs/${jobId}`, {
      signal: AbortSignal.timeout(5_000),
    })
    if (!res.ok) return NextResponse.json({ status: 'failed', error: 'Job not found' }, { status: res.status })
    return NextResponse.json(await res.json())
  } catch {
    return NextResponse.json({ status: 'failed', error: 'Could not reach automation service' }, { status: 503 })
  }
}
