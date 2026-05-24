import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/postgres'
import { photoKey } from '@/lib/storage'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
}

// GET /api/extension/draft — called by the Chrome extension (Bearer token auth)
// Returns the pending item the user queued for extension publishing.
export async function GET(req: NextRequest) {
  const token = extractToken(req)
  if (!token) return json({ error: 'Missing token' }, 401, CORS)

  const rows = await db`
    SELECT
      us.user_id,
      us.extension_draft_item_id,
      us.postcode,
      i.id           AS item_id,
      i.title,
      i.description,
      i.price,
      i.price_type,
      i.condition,
      i.category,
      i.shipping,
      i.photo_keys
    FROM user_settings us
    LEFT JOIN items i ON i.id = us.extension_draft_item_id
    WHERE us.extension_token = ${token}
    LIMIT 1
  `

  if (rows.length === 0) return json({ error: 'Invalid token' }, 401, CORS)

  const row = rows[0]
  if (!row.extension_draft_item_id) return json({ pending: false }, 200, CORS)

  const userId = row.user_id as string
  const itemId = row.item_id as string
  const rawKeys = row.photo_keys as string[] | null
  const photoUrls = (rawKeys ?? []).map(
    (photoId) => `/api/photos?key=${encodeURIComponent(photoKey(userId, itemId, photoId))}`
  )

  return json({
    pending: true,
    item: {
      id: itemId,
      title: row.title as string,
      description: row.description as string,
      price: row.price != null ? Number(row.price) : null,
      priceType: row.price_type as string,
      condition: row.condition as string,
      category: row.category as string,
      shipping: row.shipping as string,
      postcode: row.postcode as string | null,
      photoUrls,
    },
  }, 200, CORS)
}

// POST /api/extension/draft — called by the SnapSell UI (session auth)
// Stores the item ID so the extension can pick it up.
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) return json({ error: 'Unauthorized' }, 401)

  let body: unknown
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON' }, 400) }

  const { itemId } = body as { itemId?: string }
  if (!itemId) return json({ error: 'Missing itemId' }, 400)

  const userId = session.user.id as string

  const found = await db`
    SELECT id FROM items WHERE id = ${itemId} AND user_id = ${userId} LIMIT 1
  `
  if (found.length === 0) return json({ error: 'Item not found' }, 404)

  await db`
    UPDATE user_settings
    SET extension_draft_item_id = ${itemId}
    WHERE user_id = ${userId}
  `

  return json({ success: true })
}

// DELETE /api/extension/draft — called by the extension after successful form fill (Bearer token)
// Clears the pending draft so subsequent page loads start fresh.
export async function DELETE(req: NextRequest) {
  const token = extractToken(req)
  if (!token) return json({ error: 'Missing token' }, 401, CORS)

  await db`
    UPDATE user_settings
    SET extension_draft_item_id = NULL
    WHERE extension_token = ${token}
  `

  return json({ success: true }, 200, CORS)
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS })
}

function extractToken(req: NextRequest): string | null {
  const authHeader = req.headers.get('Authorization')
  if (authHeader?.startsWith('Bearer ')) return authHeader.slice(7)
  return req.nextUrl.searchParams.get('token')
}

function json(body: unknown, status = 200, headers?: Record<string, string>) {
  return NextResponse.json(body, { status, headers })
}
