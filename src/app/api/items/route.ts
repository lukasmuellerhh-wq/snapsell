import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/postgres'
import { getPhotoUrl, photoKey } from '@/lib/storage'
import type { Item, ItemCondition, ItemStatus, PriceType, ShippingOption, CachedPriceSuggestion } from '@/lib/types'

// ─── DB row → Item ────────────────────────────────────────────────────────────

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
  }
}

// ─── GET /api/items — list items for current user ─────────────────────────────

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = session.user.id

  const rows = await db`
    SELECT * FROM items
    WHERE user_id = ${userId}
    ORDER BY updated_at DESC
    LIMIT 200
  `

  const items = await Promise.all(
    rows.map(async (row) => {
      const item = mapRow(row)
      const coverUrl = item.photoKeys.length > 0
        ? await getPhotoUrl(photoKey(userId, item.id, item.photoKeys[0])).catch(() => null)
        : null
      return { ...item, coverUrl }
    }),
  )

  return NextResponse.json({ items })
}

// ─── POST /api/items — create a new item ─────────────────────────────────────

const createSchema = z.object({
  title: z.string().max(60).default(''),
  description: z.string().default(''),
  category: z.string().default(''),
  condition: z.enum(['new', 'like-new', 'good', 'fair', 'poor']).default('good'),
  tags: z.array(z.string()).default([]),
  price: z.number().nullable().default(null),
  currency: z.string().default('EUR'),
  status: z.enum(['draft', 'published', 'sold']).default('draft'),
  shipping: z.enum(['shipping', 'pickup', 'both']).default('pickup'),
  brand: z.string().nullable().optional(),
  size: z.string().nullable().optional(),
  color: z.string().nullable().optional(),
})

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = session.user.id

  const body = await req.json().catch(() => ({}))
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const { title, description, category, condition, tags, price, currency, status, shipping, brand, size, color } = parsed.data

  const rows = await db`
    INSERT INTO items (user_id, title, description, category, condition, tags, price, currency, status, shipping, brand, size, color)
    VALUES (${userId}, ${title}, ${description}, ${category}, ${condition}, ${tags}, ${price}, ${currency}, ${status}, ${shipping}, ${brand ?? null}, ${size ?? null}, ${color ?? null})
    RETURNING *
  `

  return NextResponse.json(mapRow(rows[0]), { status: 201 })
}
