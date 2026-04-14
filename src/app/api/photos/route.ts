import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { s3 } from '@/lib/storage'

const BUCKET = process.env.MINIO_BUCKET ?? 'photos'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const key = req.nextUrl.searchParams.get('key')
  if (!key) return NextResponse.json({ error: 'Missing key' }, { status: 400 })

  // Key format: userId/itemId/photoId.jpg — verify the user owns this photo
  const keyUserId = key.split('/')[0]
  if (keyUserId !== session.user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    const command = new GetObjectCommand({ Bucket: BUCKET, Key: key })
    const response = await s3.send(command)

    if (!response.Body) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    const bytes = await response.Body.transformToByteArray()

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': response.ContentType ?? 'image/jpeg',
        'Cache-Control': 'private, max-age=3600',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
}
