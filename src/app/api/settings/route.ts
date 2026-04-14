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
  // Accept either plaintext (new flow) or pre-encrypted (legacy settings page)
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
    SELECT postcode, city, ka_email, ka_password_encrypted, ka_iv
    FROM user_settings
    WHERE user_id = ${session.user.id}
    LIMIT 1
  `

  if (rows.length === 0) {
    return NextResponse.json({ postcode: '', city: '', kaEmail: '', kaPasswordEncrypted: null, kaIv: null, kaPassword: '' })
  }

  const row = rows[0]
  const enc = row.ka_password_encrypted as string | null
  const iv = row.ka_iv as string | null

  // Try to decrypt server-side (new format). Old client-encrypted values return null → user must re-enter.
  const kaPassword = enc && iv ? (decryptServer(enc, iv) ?? '') : ''

  return NextResponse.json({
    postcode: row.postcode ?? '',
    city: row.city ?? '',
    kaEmail: row.ka_email ?? '',
    kaPasswordEncrypted: enc,
    kaIv: iv,
    kaPassword,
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

  // Determine encrypted password to store:
  // - If plaintext kaPassword provided → encrypt server-side (new flow, works on any origin)
  // - If kaPasswordEncrypted/kaIv provided → store as-is (legacy settings page flow)
  // - If neither → leave existing password unchanged
  let encryptedToStore: string | undefined
  let ivToStore: string | undefined

  if (parsed.data.kaPassword) {
    const result = encryptServer(parsed.data.kaPassword)
    encryptedToStore = result.encrypted
    ivToStore = result.iv
  } else if (parsed.data.kaPasswordEncrypted && parsed.data.kaIv) {
    encryptedToStore = parsed.data.kaPasswordEncrypted
    ivToStore = parsed.data.kaIv
  }

  if (encryptedToStore && ivToStore) {
    // Update all fields including password
    await db`
      INSERT INTO user_settings (user_id, postcode, city, ka_email, ka_password_encrypted, ka_iv, updated_at)
      VALUES (${userId}, ${postcode ?? null}, ${city ?? null}, ${kaEmail ?? null}, ${encryptedToStore}, ${ivToStore}, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        postcode              = EXCLUDED.postcode,
        city                  = EXCLUDED.city,
        ka_email              = EXCLUDED.ka_email,
        ka_password_encrypted = EXCLUDED.ka_password_encrypted,
        ka_iv                 = EXCLUDED.ka_iv,
        updated_at            = NOW()
    `
  } else {
    // Update everything except the password (leave existing encrypted value intact)
    await db`
      INSERT INTO user_settings (user_id, postcode, city, ka_email, updated_at)
      VALUES (${userId}, ${postcode ?? null}, ${city ?? null}, ${kaEmail ?? null}, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        postcode   = EXCLUDED.postcode,
        city       = EXCLUDED.city,
        ka_email   = EXCLUDED.ka_email,
        updated_at = NOW()
    `
  }

  return NextResponse.json({ success: true })
}
