'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import type { Item, ItemCondition } from '@/lib/types'
import { CONDITIONS } from '@/lib/types'
import { VintedFieldsSheet, type VintedFields } from '@/components/VintedFieldsSheet'
import { ExternalLink, ClipboardCheck, Send } from 'lucide-react'

interface VintedPublishSectionProps {
  item: Item
  photoUrls?: string[]
  onItemUpdate: (updates: Partial<Item>) => void
}

export function VintedPublishSection({ item, photoUrls = [], onItemUpdate }: VintedPublishSectionProps) {
  const [fieldsOpen, setFieldsOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [lastFields, setLastFields] = useState<VintedFields | null>(null)

  const canOpen = !!(item.title && item.description && item.price !== null)

  const initialFields: VintedFields = {
    brand: item.brand || '',
    noBrand: !item.brand,
    size: item.size || '',
    color: item.color || '',
    condition: item.condition as ItemCondition,
  }

  const handleConfirm = async (fields: VintedFields) => {
    setFieldsOpen(false)

    // Persist brand/size/color to item
    await fetch(`/api/items/${item.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brand: fields.brand, size: fields.size, color: fields.color }),
    }).catch(() => {})
    onItemUpdate({ brand: fields.brand, size: fields.size, color: fields.color })

    // Copy description to clipboard
    navigator.clipboard.writeText(item.description || '').catch(() => {})
    toast.success('Beschreibung kopiert — Vinted wird geöffnet')

    // Open Vinted listing form
    window.open('https://www.vinted.de/items/new', '_blank')

    setLastFields(fields)
    setCopied(true)
  }

  const conditionLabel = (value: string) =>
    CONDITIONS.find((c) => c.value === value)?.label ?? value

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium">Auf Vinted eintragen</h3>

      {copied && lastFields ? (
        <div className="rounded-xl border bg-card p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <ClipboardCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Beschreibung kopiert — Vinted geöffnet</span>
          </div>

          {/* Photos — tap to open/save, then upload to Vinted */}
          {photoUrls.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">Fotos zum Hochladen auf Vinted speichern:</p>
              <div className="grid grid-cols-4 gap-1.5">
                {photoUrls.map((url, i) => (
                  <a key={i} href={url} target="_blank" rel="noopener noreferrer" download>
                    <img
                      src={url}
                      alt={`Foto ${i + 1}`}
                      className="w-full aspect-square object-cover rounded-lg border"
                    />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Summary for manual entry */}
          <div className="text-sm space-y-1 border rounded-lg p-3 bg-muted/40">
            <div className="flex justify-between"><span className="text-muted-foreground">Titel</span><span className="font-medium text-right max-w-[60%] truncate">{item.title}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Preis</span><span className="font-medium">{item.price} €</span></div>
            {lastFields.brand && !lastFields.noBrand && <div className="flex justify-between"><span className="text-muted-foreground">Marke</span><span className="font-medium">{lastFields.brand}</span></div>}
            {lastFields.noBrand && <div className="flex justify-between"><span className="text-muted-foreground">Marke</span><span className="font-medium">No Brand</span></div>}
            {lastFields.size && <div className="flex justify-between"><span className="text-muted-foreground">Größe</span><span className="font-medium">{lastFields.size}</span></div>}
            {lastFields.color && <div className="flex justify-between"><span className="text-muted-foreground">Farbe</span><span className="font-medium">{lastFields.color}</span></div>}
            <div className="flex justify-between"><span className="text-muted-foreground">Zustand</span><span className="font-medium">{conditionLabel(lastFields.condition)}</span></div>
          </div>

          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              className="flex-1"
              onClick={() => window.open('https://www.vinted.de/items/new', '_blank')}
            >
              <ExternalLink className="w-3 h-3 mr-2" />
              Vinted erneut öffnen
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="flex-1"
              onClick={() => {
                navigator.clipboard.writeText(item.description || '').catch(() => {})
                toast.success('Beschreibung erneut kopiert')
              }}
            >
              <ClipboardCheck className="w-3 h-3 mr-2" />
              Beschreibung kopieren
            </Button>
          </div>

          <Button
            size="sm"
            variant="ghost"
            className="w-full text-muted-foreground"
            onClick={() => { setCopied(false); setLastFields(null) }}
          >
            <Send className="w-3 h-3 mr-2" />
            Erneut eintragen
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <Button
            onClick={() => setFieldsOpen(true)}
            disabled={!canOpen}
            className="w-full bg-[#09B1BA] hover:bg-[#079aa2] text-white"
            size="lg"
          >
            <ExternalLink className="w-4 h-4 mr-2" />
            Auf Vinted eintragen
          </Button>
          {!canOpen && (
            <p className="text-xs text-muted-foreground text-center">
              Titel, Beschreibung und Preis erforderlich
            </p>
          )}
        </div>
      )}

      <VintedFieldsSheet
        open={fieldsOpen}
        onOpenChange={setFieldsOpen}
        initialFields={initialFields}
        onConfirm={handleConfirm}
        isPublishing={false}
      />
    </div>
  )
}
