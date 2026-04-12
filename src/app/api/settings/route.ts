import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/postgres'

const settingsSchema = z.object({
  postcode: z.string().max(10).optional(),
  city: z.string().max(100).optional(),
  kaEmail: z.string().email().optional().or(z.literal('')),
  kaPasswordEncrypted: z.string().optional(),
  kaIv: z.string().optional(),
})

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rows = await db`
    SELECT postcode, city, ka_email, ka_password_encrypted, ka_iv
    FROM user_settings
    WHERE user_id = ${session.user.id}
    LIMIT 1
  `

  if (rows.length === 0) {
    return NextResponse.json({ postcode: '', city: '', kaEmail: '', kaPasswordEncrypted: null, kaIv: null })
  }

  const row = rows[0]
  return NextResponse.json({
    postcode: row.postcode ?? '',
    city: row.city ?? '',
    kaEmail: row.ka_email ?? '',
    kaPasswordEncrypted: row.ka_password_encrypted ?? null,
    kaIv: row.ka_iv ?? null,
  })
}

export async function PUT(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = settingsSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
  }

  const { postcode, city, kaEmail, kaPasswordEncrypted, kaIv } = parsed.data
  const userId = session.user.id

  await db`
    INSERT INTO user_settings (user_id, postcode, city, ka_email, ka_password_encrypted, ka_iv, updated_at)
    VALUES (${userId}, ${postcode ?? null}, ${city ?? null}, ${kaEmail ?? null}, ${kaPasswordEncrypted ?? null}, ${kaIv ?? null}, NOW())
    ON CONFLICT (user_id) DO UPDATE SET
      postcode               = EXCLUDED.postcode,
      city                   = EXCLUDED.city,
      ka_email               = EXCLUDED.ka_email,
      ka_password_encrypted  = EXCLUDED.ka_password_encrypted,
      ka_iv                  = EXCLUDED.ka_iv,
      updated_at             = NOW()
  `

  return NextResponse.json({ success: true })
}
