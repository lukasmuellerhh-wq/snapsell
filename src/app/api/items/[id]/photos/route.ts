import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/postgres'
import { uploadPhoto, getPhotoUrl, photoKey, ensureBucket } from '@/lib/storage'

type Params = { params: Promise<{ id: string }> }

// ─── POST /api/items/[id]/photos — upload a photo to MinIO ───────────────────

export async function POST(req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = session.user.id
  const { id: itemId } = await params

  // Verify item ownership
  const rows = await db`
    SELECT photo_keys FROM items WHERE id = ${itemId} AND user_id = ${userId} LIMIT 1
  `
  if (rows.length === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const currentKeys = rows[0].photo_keys as string[]
  if (currentKeys.length >= 10) {
    return NextResponse.json({ error: 'Maximum 10 photos per item' }, { status: 422 })
  }

  const formData = await req.formData().catch(() => null)
  const file = formData?.get('file') as File | null
  if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 })

  const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']
  if (!ACCEPTED.includes(file.type)) {
    return NextResponse.json({ error: 'Unsupported file type' }, { status: 415 })
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const photoId = crypto.randomUUID()

  await ensureBucket()
  await uploadPhoto(userId, itemId, photoId, buffer, 'image/jpeg')

  // Append photoId to photo_keys
  const updatedKeys = [...currentKeys, photoId]
  await db`
    UPDATE items SET photo_keys = ${updatedKeys}, updated_at = NOW()
    WHERE id = ${itemId} AND user_id = ${userId}
  `

  const url = await getPhotoUrl(photoKey(userId, itemId, photoId))
  return NextResponse.json({ id: photoId, url }, { status: 201 })
}
