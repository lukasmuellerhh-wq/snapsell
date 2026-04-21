import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { getPhotoUrlInternal, photoKey } from '@/lib/storage'
import { log } from '@/lib/logger'

/**
 * Kleinanzeigen Publishing API
 *
 * POST /api/publish/kleinanzeigen
 *   Forwards the publish job to the ka-automation microservice.
 *   The automation service uses Playwright to automate Kleinanzeigen.de.
 *   Returns a jobId immediately; the client polls for status.
 *
 * GET /api/publish/kleinanzeigen?jobId=xxx
 *   Polls job status from the automation service.
 *
 * The ka-automation service URL is set via KA_AUTOMATION_URL env var.
 * See /ka-automation directory for the Docker container source.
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

  // If the automation service is not configured, return a helpful error
  if (!process.env.KA_AUTOMATION_URL) {
    return NextResponse.json(
      {
        error: 'KA_AUTOMATION_URL not configured',
        message: 'The Kleinanzeigen automation service is not running. Set KA_AUTOMATION_URL in .env.local and start the ka-automation service.',
        fallback: true,
      },
      { status: 503 },
    )
  }

  // Convert photoKeys → presigned MinIO URLs signed for the Docker-internal hostname
  // so ka-automation (running inside Docker) can fetch them directly from minio:9000.
  // photoKeys are bare UUIDs — the full S3 key is userId/itemId/photoId.jpg
  const userId = session.user?.id as string
  const payload = body as Record<string, unknown>
  const item = payload.item as Record<string, unknown> | undefined
  if (item && Array.isArray(item.photoKeys) && item.photoKeys.length > 0) {
    const itemId = item.id as string
    item.photoUrls = await Promise.all(
      (item.photoKeys as string[]).map((photoId) =>
        getPhotoUrlInternal(photoKey(userId, itemId, photoId))
      )
    )
    delete item.photoKeys
  }

  const itemId = (item as Record<string, unknown> | undefined)?.id as string | undefined
  log('publish.started', { itemId, userId })

  try {
    const res = await fetch(`${KA_SERVICE_URL}/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    })

    if (!res.ok) {
      const error = await res.text()
      log('publish.failed', { itemId, userId, error }, 'error')
      return NextResponse.json({ error: `Automation service error: ${error}` }, { status: res.status })
    }

    const data = await res.json()
    log('publish.queued', { itemId, userId, jobId: data.jobId })
    return NextResponse.json(data)
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    log('publish.failed', { itemId, userId, error }, 'error')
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
  if (!jobId) {
    return NextResponse.json({ error: 'Missing jobId' }, { status: 400 })
  }

  if (!process.env.KA_AUTOMATION_URL) {
    return NextResponse.json({ status: 'failed', error: 'KA_AUTOMATION_URL not configured' }, { status: 503 })
  }

  try {
    const res = await fetch(`${KA_SERVICE_URL}/jobs/${jobId}`, {
      signal: AbortSignal.timeout(5_000),
    })
    if (!res.ok) {
      return NextResponse.json({ status: 'failed', error: 'Job not found' }, { status: res.status })
    }
    const data = await res.json()
    return NextResponse.json(data)
  } catch (err) {
    console.error('[/api/publish/kleinanzeigen GET]', err)
    return NextResponse.json({ status: 'failed', error: 'Could not reach automation service' }, { status: 503 })
  }
}
