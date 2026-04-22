'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Loader2 } from 'lucide-react'
import {
  VINTED_COLORS,
  VINTED_CLOTHING_SIZES,
  VINTED_SHOE_SIZES,
  CONDITIONS,
  type ItemCondition,
} from '@/lib/types'

export interface VintedFields {
  brand: string
  noBrand: boolean
  size: string
  color: string
  condition: ItemCondition
}

interface VintedFieldsSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialFields: VintedFields
  onConfirm: (fields: VintedFields) => void
  isPublishing: boolean
}

export function VintedFieldsSheet({
  open,
  onOpenChange,
  initialFields,
  onConfirm,
  isPublishing,
}: VintedFieldsSheetProps) {
  const [brand, setBrand] = useState(initialFields.brand)
  const [noBrand, setNoBrand] = useState(initialFields.noBrand)
  const [size, setSize] = useState(initialFields.size)
  const [color, setColor] = useState(initialFields.color)
  const [condition, setCondition] = useState<ItemCondition>(initialFields.condition)

  // BUG-5 fix: sync state from props each time the sheet opens
  useEffect(() => {
    if (open) {
      setBrand(initialFields.brand)
      setNoBrand(initialFields.noBrand)
      setSize(initialFields.size)
      setColor(initialFields.color)
      setCondition(initialFields.condition)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const canSubmit = (noBrand || brand.trim().length > 0) && size && color

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-2xl max-h-[92dvh] overflow-y-auto">
        <SheetHeader className="mb-5">
          <SheetTitle>Vinted-Felder prüfen</SheetTitle>
          <SheetDescription>
            Bitte überprüfe Marke, Größe und Farbe bevor du veröffentlichst.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 pb-6">
          {/* Brand */}
          <div className="space-y-2">
            <Label>Marke</Label>
            <Input
              value={noBrand ? '' : brand}
              onChange={(e) => { setBrand(e.target.value); setNoBrand(false) }}
              placeholder="z.B. Nike, Zara, H&M…"
              disabled={noBrand}
            />
            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                id="no-brand"
                checked={noBrand}
                onCheckedChange={(checked) => {
                  setNoBrand(!!checked)
                  if (checked) setBrand('')
                }}
              />
              <label htmlFor="no-brand" className="text-sm text-muted-foreground cursor-pointer">
                Keine Marke / No Brand
              </label>
            </div>
          </div>

          {/* Size */}
          <div className="space-y-2">
            <Label>Größe <span className="text-destructive">*</span></Label>
            <Select value={size} onValueChange={setSize}>
              <SelectTrigger>
                <SelectValue placeholder="Größe wählen…" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectLabel>Kleidung</SelectLabel>
                  {VINTED_CLOTHING_SIZES.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectGroup>
                <SelectGroup>
                  <SelectLabel>Schuhe (EU)</SelectLabel>
                  {VINTED_SHOE_SIZES.map((s) => (
                    <SelectItem key={`shoe-${s}`} value={`Schuhgröße ${s}`}>Schuhgröße {s}</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          {/* Color */}
          <div className="space-y-2">
            <Label>Farbe <span className="text-destructive">*</span></Label>
            <Select value={color} onValueChange={setColor}>
              <SelectTrigger>
                <SelectValue placeholder="Farbe wählen…" />
              </SelectTrigger>
              <SelectContent>
                {VINTED_COLORS.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Condition */}
          <div className="space-y-2">
            <Label>Zustand</Label>
            <Select value={condition} onValueChange={(v) => setCondition(v as ItemCondition)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONDITIONS.map((c) => (
                  <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            onClick={() => onConfirm({ brand: noBrand ? 'No Brand' : brand.trim(), noBrand, size, color, condition })}
            disabled={!canSubmit || isPublishing}
            size="lg"
            className="w-full"
          >
            {isPublishing
              ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Wird vorbereitet…</>
              : 'Vinted öffnen & Beschreibung kopieren'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
