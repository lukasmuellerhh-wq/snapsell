'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sparkles, Loader2, TrendingUp, X, ExternalLink, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import type { CachedPriceSuggestion } from '@/lib/types'

interface PriceWidgetProps {
  title: string
  category: string
  condition: string
  price: number | null
  onPriceChange: (price: number | null) => void
  initialSuggestion?: CachedPriceSuggestion | null
  onSuggestionChange?: (suggestion: CachedPriceSuggestion | null) => void
}

export function PriceWidget({ title, category, condition, price, onPriceChange, initialSuggestion, onSuggestionChange }: PriceWidgetProps) {
  const [loading, setLoading] = useState(false)
  const [suggestion, setSuggestion] = useState<CachedPriceSuggestion | null>(initialSuggestion ?? null)
  const [rawValue, setRawValue] = useState(price !== null ? String(price) : '')

  const handleInputChange = (val: string) => {
    setRawValue(val)
    const n = parseFloat(val)
    onPriceChange(isNaN(n) ? null : Math.max(0, n))
  }

  const getSuggestion = async () => {
    if (!title) { toast.error('Bitte zuerst einen Titel eingeben'); return }
    setLoading(true)
    try {
      const res = await fetch('/api/price-suggestion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, category, condition }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const cached: CachedPriceSuggestion = { ...data, cachedAt: new Date().toISOString() }
      setSuggestion(cached)
      onSuggestionChange?.(cached)
    } catch {
      toast.error('Preisvorschlag konnte nicht geladen werden')
    } finally {
      setLoading(false)
    }
  }

  const acceptSuggestion = () => {
    if (!suggestion || suggestion.suggestedPrice === null) return
    const val = suggestion.suggestedPrice.toFixed(2)
    setRawValue(val)
    onPriceChange(suggestion.suggestedPrice)
    toast.success(`Preis auf €${val} gesetzt`)
  }

  return (
    <div className="space-y-3">
      <Label>Preis (€)</Label>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">€</span>
          <Input
            type="number"
            min="0"
            step="0.50"
            value={rawValue}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="0.00"
            className="pl-7"
          />
        </div>
        <Button
          variant="outline"
          onClick={getSuggestion}
          disabled={loading || !title}
          title={suggestion ? 'Preis aktualisieren' : 'KI-Preisvorschlag'}
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : suggestion ? <RefreshCw className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
        </Button>
      </div>

      {/* Suggestion card */}
      {suggestion && (
        <div className="rounded-xl border border-border bg-accent/30 p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary shrink-0" />
              <span className="text-sm font-medium">Preisvorschlag</span>
            </div>
            <button onClick={() => { setSuggestion(null); onSuggestionChange?.(null) }} className="text-muted-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>

          {suggestion.suggestedPrice === null ? (
            <p className="text-sm text-muted-foreground">{suggestion.rationale || 'Keine vergleichbaren Anzeigen gefunden.'}</p>
          ) : (
            <>
              <div className="flex items-end gap-3">
                <div>
                  <p className="text-2xl font-bold text-primary">€{suggestion.suggestedPrice.toFixed(2)}</p>
                  <p className="text-xs text-muted-foreground">
                    Spanne: €{(suggestion.min ?? suggestion.suggestedPrice).toFixed(2)} – €{(suggestion.max ?? suggestion.suggestedPrice).toFixed(2)}
                    {suggestion.sourceCount > 0 && ` · ${suggestion.sourceCount} Anzeigen`}
                    {suggestion.cachedAt && ` · ${new Date(suggestion.cachedAt).toLocaleDateString('de-DE')}`}
                  </p>
                </div>
              </div>

              {suggestion.rationale && (
                <p className="text-xs text-muted-foreground leading-relaxed">{suggestion.rationale}</p>
              )}

              {suggestion.sources && suggestion.sources.length > 0 && (
                <div className="space-y-1.5">
                  {(condition === 'new' ? suggestion.sources.slice(0, 1) : suggestion.sources.slice(0, 2)).map((src, i) => (
                    <a
                      key={i}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-xs text-primary hover:underline truncate"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{condition === 'new' ? 'Neupreis ansehen' : `Vergleichsanzeige ${i + 1}`}: {src.title} – €{src.price.toFixed(2)}</span>
                    </a>
                  ))}
                </div>
              )}
            </>
          )}

          {suggestion.suggestedPrice !== null && (
            <Button onClick={acceptSuggestion} size="sm" className="w-full">
              €{suggestion.suggestedPrice.toFixed(2)} übernehmen
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
