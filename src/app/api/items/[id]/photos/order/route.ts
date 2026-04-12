import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/postgres'

type Params = { params: Promise<{ id: string }> }

const orderSchema = z.object({
  photoKeys: z.array(z.string()),
})

// ─── PUT /api/items/[id]/photos/order — reorder photos ───────────────────────

export async function PUT(req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = session.user.id
  const { id: itemId } = await params

  const body = await req.json().catch(() => ({}))
  const parsed = orderSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })

  const rows = await db`
    SELECT photo_keys FROM items WHERE id = ${itemId} AND user_id = ${userId} LIMIT 1
  `
  if (rows.length === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const currentKeys = rows[0].photo_keys as string[]
  const newKeys = parsed.data.photoKeys

  // Must be a permutation of the current keys
  const currentSet = new Set(currentKeys)
  const valid = newKeys.length === currentKeys.length && newKeys.every((k) => currentSet.has(k))
  if (!valid) return NextResponse.json({ error: 'Invalid photo keys' }, { status: 422 })

  await db`
    UPDATE items SET photo_keys = ${newKeys}, updated_at = NOW()
    WHERE id = ${itemId} AND user_id = ${userId}
  `

  return NextResponse.json({ photoKeys: newKeys })
}
