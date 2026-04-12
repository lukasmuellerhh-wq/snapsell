import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/postgres'
import { deletePhoto, photoKey } from '@/lib/storage'

type Params = { params: Promise<{ id: string; photoId: string }> }

// ─── DELETE /api/items/[id]/photos/[photoId] ─────────────────────────────────

export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = session.user.id
  const { id: itemId, photoId } = await params

  const rows = await db`
    SELECT photo_keys FROM items WHERE id = ${itemId} AND user_id = ${userId} LIMIT 1
  `
  if (rows.length === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const currentKeys = rows[0].photo_keys as string[]
  if (!currentKeys.includes(photoId)) {
    return NextResponse.json({ error: 'Photo not found' }, { status: 404 })
  }

  // Delete from MinIO (best-effort — don't fail the request if MinIO is unavailable)
  await deletePhoto(photoKey(userId, itemId, photoId)).catch((err) =>
    console.error('[DELETE photo] MinIO error:', err),
  )

  const updatedKeys = currentKeys.filter((k) => k !== photoId)
  await db`
    UPDATE items SET photo_keys = ${updatedKeys}, updated_at = NOW()
    WHERE id = ${itemId} AND user_id = ${userId}
  `

  return new NextResponse(null, { status: 204 })
}
