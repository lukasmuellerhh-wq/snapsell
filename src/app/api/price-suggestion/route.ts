import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { auth } from '@/lib/auth'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const RequestSchema = z.object({
  title: z.string().min(1).max(200),
  category: z.string().max(100).optional().default(''),
  condition: z.string().max(50).optional().default(''),
})

const CONDITION_LABELS: Record<string, string> = {
  new: 'Neu',
  'like-new': 'Wie neu',
  good: 'Gut',
  fair: 'In Ordnung',
  poor: 'Stark gebraucht',
}

export interface PriceSource {
  title: string
  url: string
  price: number
}

interface PriceResult {
  suggestedPrice: number | null
  min: number | null
  max: number | null
  sourceCount: number
  rationale: string
  sources?: PriceSource[]
}

function parseAndClamp(data: PriceResult): PriceResult {
  if (data.suggestedPrice === null) return data
  return {
    ...data,
    suggestedPrice: Math.max(1, Number(data.suggestedPrice)),
    min: Math.max(1, Number(data.min)),
    max: Math.max(Math.max(1, Number(data.suggestedPrice)), Number(data.max)),
  }
}

function extractJson(text: string): PriceResult {
  const cleaned = text.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim()
  return JSON.parse(cleaned)
}

/** Try Claude with live web search (requires web_search feature on the account) */
async function withWebSearch(searchQuery: string): Promise<PriceResult> {
  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1024,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 } as any],
    messages: [
      {
        role: 'user',
        content: `Suche nach aktuellen Secondhand-Preisen für "${searchQuery}" auf Kleinanzeigen.de und eBay.de.
Antworte NUR mit einem validen JSON-Objekt (kein Markdown):
{"suggestedPrice":<Median €>,"min":<Min €>,"max":<Max €>,"sourceCount":<Anzahl>,"rationale":"<1-2 Sätze auf Deutsch>","sources":[{"title":"<Anzeigentitel>","url":"<URL der Anzeige>","price":<Preis in €>}]}
Füge bis zu 2 konkrete Anzeigen-Links in "sources" ein. Falls keine Preise gefunden: {"suggestedPrice":null,"min":null,"max":null,"sourceCount":0,"rationale":"Keine vergleichbaren Anzeigen gefunden.","sources":[]}`,
      },
    ],
  })

  const textBlock = response.content.findLast((b) => b.type === 'text')
  if (!textBlock || textBlock.type !== 'text') throw new Error('No text block in web-search response')
  return extractJson(textBlock.text)
}

/** Fallback: Claude estimates price from training knowledge — no web search needed */
async function withKnowledgeEstimate(title: string, category: string, condition: string): Promise<PriceResult> {
  const condLabel = CONDITION_LABELS[condition] || condition
  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 512,
    messages: [
      {
        role: 'user',
        content: `Schätze einen realistischen Secondhand-Preis für folgenden Artikel auf dem deutschen Markt (Kleinanzeigen.de, eBay):
Artikel: "${title}"
Kategorie: ${category || 'unbekannt'}
Zustand: ${condLabel || 'unbekannt'}

Antworte NUR mit einem validen JSON-Objekt (kein Markdown):
{"suggestedPrice":<empfohlener Preis in €>,"min":<Mindestpreis>,"max":<Höchstpreis>,"sourceCount":0,"rationale":"<1-2 Sätze Begründung auf Deutsch, inklusive Hinweis dass dies eine KI-Schätzung ist>","sources":[]}`,
      },
    ],
  })

  const textBlock = response.content.find((b) => b.type === 'text')
  if (!textBlock || textBlock.type !== 'text') throw new Error('No text block in knowledge response')
  return extractJson(textBlock.text)
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: 'ANTHROPIC_API_KEY not configured' }, { status: 503 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const parsed = RequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 })
  }

  const { title, category, condition } = parsed.data
  const condLabel = CONDITION_LABELS[condition] || condition
  const searchQuery = `${title}${condLabel ? ` ${condLabel}` : ''}${category ? ` ${category}` : ''}`

  // Try web search first, fall back to knowledge-based estimate
  try {
    const data = await withWebSearch(searchQuery).catch(async (webErr) => {
      console.warn('[price-suggestion] web_search unavailable, falling back to knowledge estimate:', webErr?.message)
      return withKnowledgeEstimate(title, category, condition)
    })
    return NextResponse.json(parseAndClamp(data))
  } catch (err) {
    console.error('[/api/price-suggestion]', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Price suggestion failed' }, { status: 500 })
  }
}
