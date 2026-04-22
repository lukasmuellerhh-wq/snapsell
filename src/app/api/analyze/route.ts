import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { auth } from '@/lib/auth'
import { log } from '@/lib/logger'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: 'ANTHROPIC_API_KEY not configured' }, { status: 503 })
  }

  const userId = session.user?.id as string
  const start = Date.now()
  log('analyze.called', { userId })

  try {
    const formData = await req.formData()
    const files = formData.getAll('images') as File[]
    const hints = (formData.get('hints') as string | null)?.trim() || ''
    const shipping = (formData.get('shipping') as string | null) ?? 'pickup'

    if (files.length === 0) {
      return NextResponse.json({ error: 'No images provided' }, { status: 400 })
    }

    const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif']
    const SUPPORTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const
    type SupportedType = (typeof SUPPORTED_TYPES)[number]

    const hasUnsupported = files.slice(0, 3).some(
      (f) => f.type && !ACCEPTED_TYPES.includes(f.type)
    )
    if (hasUnsupported) {
      return NextResponse.json({ error: 'Unsupported file type. Use JPEG, PNG, WebP, or HEIC.' }, { status: 415 })
    }

    const imageContent: Anthropic.ImageBlockParam[] = await Promise.all(
      files.slice(0, 3).map(async (file) => {
        const buffer = await file.arrayBuffer()
        const base64 = Buffer.from(buffer).toString('base64')
        // HEIC/HEIF and unknown types fall back to 'image/jpeg' — client should have
        // already converted via normalizeImage(), this is a server-side safety net
        const rawType = file.type || 'image/jpeg'
        const mediaType: SupportedType = (SUPPORTED_TYPES as readonly string[]).includes(rawType)
          ? (rawType as SupportedType)
          : 'image/jpeg'
        return {
          type: 'image' as const,
          source: { type: 'base64' as const, media_type: mediaType, data: base64 },
        }
      }),
    )

    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: [
            ...imageContent,
            {
              type: 'text',
              text: `Analysiere diesen Secondhand-Artikel für eine Anzeige auf Kleinanzeigen.de.${hints ? `\n\nZusätzliche Hinweise vom Verkäufer: ${hints}` : ''}
Antworte NUR mit einem validen JSON-Objekt (kein Markdown, kein Text davor oder danach):
{
  "titleOptions": ["Titel-Option 1 auf Deutsch, max 60 Zeichen", "Titel-Option 2 — andere Formulierung, max 60 Zeichen", "Titel-Option 3 — noch eine Variante, max 60 Zeichen"],
  "description": "Anzeigentext auf Deutsch, 60-120 Wörter. Schreibe locker und direkt, als würdest du einem Bekannten schreiben. Beginne mit 'Hey, ich verkaufe [Artikel]...'. Konzentriere dich auf Fakten: Was ist es, Zustand, relevante Maße oder technische Details. Hebe echte Vorteile des Artikels hervor, wenn sie offensichtlich sind — aber nur konkret und ehrlich, keine leeren Floskeln. Gliedere in 2-3 kurze Absätze (mit \\n\\n trennen).${shipping === 'both' ? ' Erwähne in einem Satz, dass Versand möglich ist, die Versandkosten aber vom Käufer getragen werden.' : ''} Schließe IMMER mit dem Satz ab: 'Privatverkauf – keine Garantie oder Rücknahme.'",
  "category": "Eine Kategorie aus: Elektronik, Kleidung & Accessoires, Möbel & Wohnen, Bücher & Medien, Sport & Freizeit, Spielzeug & Kinderbedarf, Haushalt & Küche, Fahrzeuge & Zubehör, Garten & Heimwerk, Sonstiges",
  "condition": "new, like-new, good, fair oder poor",
  "tags": ["3 bis 8 relevante Suchbegriffe auf Deutsch"],
  "confidence": "high, medium oder low",
  "brand": "Erkannte Marke als String (z.B. Nike, LEGO, Zara) — nur bei Kleidung/Accessoires/Spielzeug, sonst null",
  "size": "Kleidungsgröße als String (z.B. M, 38, Schuhgröße 42) — nur bei Kleidung/Accessoires, sonst null",
  "color": "Hauptfarbe auf Deutsch als String (z.B. Schwarz, Rot, Blau) — nur bei Kleidung/Accessoires/Spielzeug wenn eindeutig erkennbar, sonst null"
}`,
            },
          ],
        },
      ],
    })

    const text = response.content[0].type === 'text' ? response.content[0].text.trim() : ''

    // Strip any accidental markdown fences
    const cleaned = text.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim()
    const data = JSON.parse(cleaned)

    // Normalise: ensure titleOptions is always a 3-element array and set title = first option
    if (!Array.isArray(data.titleOptions) || data.titleOptions.length === 0) {
      data.titleOptions = [data.title ?? '', '', ''].slice(0, 3)
    }
    data.title = data.titleOptions[0]

    log('analyze.done', { userId, duration: Date.now() - start, confidence: data.confidence })
    return NextResponse.json(data)
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    const stack = err instanceof Error ? err.stack : undefined
    log('analyze.failed', { userId, duration: Date.now() - start, error, stack }, 'error')
    if (err instanceof SyntaxError) {
      return NextResponse.json({ error: 'Failed to parse AI response as JSON' }, { status: 422 })
    }
    return NextResponse.json({ error: 'Analysis failed' }, { status: 500 })
  }
}
