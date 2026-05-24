import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/postgres'
import { randomBytes, createCipheriv, createDecipheriv, scryptSync } from 'crypto'

// ─── Server-side AES-256-GCM encryption ──────────────────────────────────────
// Encrypts passwords server-side so client-side Web Crypto API is not required.
// This works on any origin (HTTP, local IP, HTTPS).

const ENCRYPTION_KEY = scryptSync('snapsell-server-key-v1', 'snapsell-salt', 32)
const SERVER_PREFIX = 'srv2:'

function encryptServer(text: string): { encrypted: string; iv: string } {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv)
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    encrypted: SERVER_PREFIX + Buffer.concat([encrypted, tag]).toString('base64'),
    iv: iv.toString('base64'),
  }
}

function decryptServer(encrypted: string, ivBase64: string): string | null {
  if (!encrypted.startsWith(SERVER_PREFIX)) return null // old client-encrypted format
  try {
    const iv = Buffer.from(ivBase64, 'base64')
    const data = Buffer.from(encrypted.slice(SERVER_PREFIX.length), 'base64')
    const tag = data.slice(-16)
    const encryptedData = data.slice(0, -16)
    const decipher = createDecipheriv('aes-256-gcm', ENCRYPTION_KEY, iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(encryptedData), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

// ─── Schema ───────────────────────────────────────────────────────────────────

const settingsSchema = z.object({
  postcode: z.string().max(10).optional(),
  city: z.string().max(100).optional(),
  kaEmail: z.string().email().optional().or(z.literal('')),
  kaPassword: z.string().optional(),
  kaPasswordEncrypted: z.string().optional(),
  kaIv: z.string().optional(),
})

// ─── GET /api/settings ────────────────────────────────────────────────────────

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rows = await db`
    SELECT postcode, city, ka_email, ka_password_encrypted, ka_iv, extension_token
    FROM user_settings
    WHERE user_id = ${session.user.id}
    LIMIT 1
  `

  if (rows.length === 0) {
    const token = randomBytes(32).toString('hex')
    await db`
      INSERT INTO user_settings (user_id, extension_token, updated_at)
      VALUES (${session.user.id}, ${token}, NOW())
      ON CONFLICT (user_id) DO UPDATE SET extension_token = ${token}, updated_at = NOW()
    `
    return NextResponse.json({
      postcode: '', city: '',
      kaEmail: '', kaPasswordEncrypted: null, kaIv: null, kaPassword: '',
      extensionToken: token,
    })
  }

  const row = rows[0]
  const enc = row.ka_password_encrypted as string | null
  const iv = row.ka_iv as string | null
  const kaPassword = enc && iv ? (decryptServer(enc, iv) ?? '') : ''

  // Auto-generate extension token if not yet set
  let extensionToken = row.extension_token as string | null
  if (!extensionToken) {
    extensionToken = randomBytes(32).toString('hex')
    await db`
      UPDATE user_settings SET extension_token = ${extensionToken}, updated_at = NOW()
      WHERE user_id = ${session.user.id}
    `
  }

  return NextResponse.json({
    postcode: row.postcode ?? '',
    city: row.city ?? '',
    kaEmail: row.ka_email ?? '',
    kaPasswordEncrypted: enc,
    kaIv: iv,
    kaPassword,
    extensionToken,
  })
}

// ─── PUT /api/settings ────────────────────────────────────────────────────────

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

  const { postcode, city, kaEmail } = parsed.data
  const userId = session.user.id

  // KA password: plaintext → encrypt; pre-encrypted → store as-is; absent → leave unchanged
  let kaEncToStore: string | undefined
  let kaIvToStore: string | undefined
  if (parsed.data.kaPassword) {
    const result = encryptServer(parsed.data.kaPassword)
    kaEncToStore = result.encrypted
    kaIvToStore = result.iv
  } else if (parsed.data.kaPasswordEncrypted && parsed.data.kaIv) {
    kaEncToStore = parsed.data.kaPasswordEncrypted
    kaIvToStore = parsed.data.kaIv
  }

  await db`
    INSERT INTO user_settings (user_id, postcode, city, ka_email, updated_at)
    VALUES (${userId}, ${postcode ?? null}, ${city ?? null}, ${kaEmail ?? null}, NOW())
    ON CONFLICT (user_id) DO UPDATE SET
      postcode   = EXCLUDED.postcode,
      city       = EXCLUDED.city,
      ka_email   = EXCLUDED.ka_email,
      updated_at = NOW()
  `

  if (kaEncToStore && kaIvToStore) {
    await db`
      UPDATE user_settings
      SET ka_password_encrypted = ${kaEncToStore}, ka_iv = ${kaIvToStore}, updated_at = NOW()
      WHERE user_id = ${userId}
    `
  }

  return NextResponse.json({ success: true })
}
