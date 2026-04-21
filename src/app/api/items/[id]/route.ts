import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/postgres'
import { getPhotoUrl, deletePhoto, photoKey } from '@/lib/storage'
import { log } from '@/lib/logger'
import type { Item, ItemCondition, ItemStatus, PriceType, ShippingOption, CachedPriceSuggestion } from '@/lib/types'

function mapRow(row: Record<string, unknown>): Item {
  return {
    id: row.id as string,
    title: row.title as string,
    description: row.description as string,
    category: row.category as string,
    condition: row.condition as ItemCondition,
    tags: row.tags as string[],
    price: row.price !== null ? Number(row.price) : null,
    priceType: (row.price_type as PriceType) ?? 'VB',
    shipping: (row.shipping as ShippingOption) ?? 'shipping',
    currency: row.currency as string,
    status: row.status as ItemStatus,
    photoKeys: row.photo_keys as string[],
    publishedUrl: row.published_url as string | null,
    priceSuggestion: (row.price_suggestion as CachedPriceSuggestion | null) ?? null,
    createdAt: (row.created_at as Date).toISOString(),
    updatedAt: (row.updated_at as Date).toISOString(),
    brand: (row.brand as string | null) ?? null,
    size: (row.size as string | null) ?? null,
    color: (row.color as string | null) ?? null,
    vintedUrl: (row.vinted_url as string | null) ?? null,
  }
}

type Params = { params: Promise<{ id: string }> }

// ─── GET /api/items/[id] ─────────────────────────────────────────────────────

export async function GET(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = session.user.id
  const { id } = await params

  const rows = await db`
    SELECT * FROM items WHERE id = ${id} AND user_id = ${userId} LIMIT 1
  `
  if (rows.length === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const item = mapRow(rows[0])
  const photoUrls = await Promise.all(
    item.photoKeys.map((photoId) =>
      getPhotoUrl(photoKey(userId, item.id, photoId)).catch(() => ''),
    ),
  )

  return NextResponse.json({ ...item, photoUrls })
}

// ─── PUT /api/items/[id] ─────────────────────────────────────────────────────

const updateSchema = z.object({
  title: z.string().max(60).optional(),
  description: z.string().optional(),
  category: z.string().optional(),
  condition: z.enum(['new', 'like-new', 'good', 'fair', 'poor']).optional(),
  tags: z.array(z.string()).optional(),
  price: z.number().nullable().optional(),
  priceType: z.enum(['VB', 'Festpreis', 'Zu verschenken']).optional(),
  shipping: z.enum(['shipping', 'pickup', 'both']).optional(),
  currency: z.string().optional(),
  status: z.enum(['draft', 'published', 'sold']).optional(),
  photoKeys: z.array(z.string()).optional(),
  publishedUrl: z.string().nullable().optional(),
  brand: z.string().nullable().optional(),
  size: z.string().nullable().optional(),
  color: z.string().nullable().optional(),
  vintedUrl: z.string().nullable().optional(),
  priceSuggestion: z.object({
    suggestedPrice: z.number().nullable(),
    min: z.number().nullable(),
    max: z.number().nullable(),
    sourceCount: z.number(),
    rationale: z.string(),
    sources: z.array(z.object({ title: z.string(), url: z.string(), price: z.number() })).optional(),
    cachedAt: z.string(),
  }).nullable().optional(),
})

export async function PUT(req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = session.user.id
  const { id } = await params

  // Verify ownership
  const existing = await db`SELECT id FROM items WHERE id = ${id} AND user_id = ${userId} LIMIT 1`
  if (existing.length === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const body = await req.json().catch(() => ({}))
  const parsed = updateSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })

  const data = parsed.data

  const rows = await db`
    UPDATE items SET
      title        = COALESCE(${data.title ?? null}, title),
      description  = COALESCE(${data.description ?? null}, description),
      category     = COALESCE(${data.category ?? null}, category),
      condition    = COALESCE(${data.condition ?? null}::text, condition),
      tags         = COALESCE(${data.tags ?? null}, tags),
      price        = CASE WHEN ${data.price !== undefined} THEN ${data.price ?? null} ELSE price END,
      price_type   = COALESCE(${data.priceType ?? null}, price_type),
      shipping     = COALESCE(${data.shipping ?? null}, shipping),
      currency     = COALESCE(${data.currency ?? null}, currency),
      status       = COALESCE(${data.status ?? null}::text, status),
      photo_keys   = COALESCE(${data.photoKeys ?? null}, photo_keys),
      published_url    = CASE WHEN ${data.publishedUrl !== undefined} THEN ${data.publishedUrl ?? null} ELSE published_url END,
      price_suggestion = CASE WHEN ${data.priceSuggestion !== undefined} THEN ${data.priceSuggestion ? JSON.stringify(data.priceSuggestion) : null}::jsonb ELSE price_suggestion END,
      brand            = CASE WHEN ${data.brand !== undefined} THEN ${data.brand ?? null} ELSE brand END,
      size             = CASE WHEN ${data.size !== undefined} THEN ${data.size ?? null} ELSE size END,
      color            = CASE WHEN ${data.color !== undefined} THEN ${data.color ?? null} ELSE color END,
      vinted_url       = CASE WHEN ${data.vintedUrl !== undefined} THEN ${data.vintedUrl ?? null} ELSE vinted_url END,
      updated_at       = NOW()
    WHERE id = ${id} AND user_id = ${userId}
    RETURNING *
  `

  log('item.saved', { itemId: id, userId })
  return NextResponse.json(mapRow(rows[0]))
}

// ─── DELETE /api/items/[id] ──────────────────────────────────────────────────

export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = session.user.id
  const { id } = await params

  const rows = await db`
    SELECT photo_keys FROM items WHERE id = ${id} AND user_id = ${userId} LIMIT 1
  `
  if (rows.length === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Delete all photos from MinIO
  const photoIds = rows[0].photo_keys as string[]
  await Promise.allSettled(
    photoIds.map((photoId) => deletePhoto(photoKey(userId, id, photoId))),
  )

  await db`DELETE FROM items WHERE id = ${id} AND user_id = ${userId}`

  log('item.deleted', { itemId: id, userId })
  return new NextResponse(null, { status: 204 })
}
