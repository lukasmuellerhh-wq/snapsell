import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'

const KA_SERVICE_URL = process.env.KA_AUTOMATION_URL || 'http://localhost:4000'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const jobId = req.nextUrl.searchParams.get('jobId')
  const index = req.nextUrl.searchParams.get('index')
  if (!jobId) return NextResponse.json({ error: 'Missing jobId' }, { status: 400 })

  const url = `${KA_SERVICE_URL}/jobs/${jobId}/screenshot${index ? `?index=${index}` : ''}`

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5_000) })
    if (!res.ok) return NextResponse.json({ error: 'Screenshot not found' }, { status: res.status })

    const buffer = await res.arrayBuffer()
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'image/png',
        'X-Screenshot-Name': res.headers.get('X-Screenshot-Name') ?? '',
        'X-Screenshot-Count': res.headers.get('X-Screenshot-Count') ?? '',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Could not reach automation service' }, { status: 503 })
  }
}
