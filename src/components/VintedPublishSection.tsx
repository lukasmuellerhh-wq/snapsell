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
import { toast } from 'sonner'
import type { Item, ItemCondition } from '@/lib/types'
import { VintedFieldsSheet, type VintedFields } from '@/components/VintedFieldsSheet'
import { ExternalLink, Loader2, CheckCircle, AlertCircle, Send, KeyRound } from 'lucide-react'

type JobStatus = 'idle' | 'submitting' | 'queued' | 'running' | 'done' | 'failed'

interface VintedPublishSectionProps {
  item: Item
  onItemUpdate: (updates: Partial<Item>) => void
}

export function VintedPublishSection({ item, onItemUpdate }: VintedPublishSectionProps) {
  const [status, setStatus] = useState<JobStatus>('idle')
  const [jobId, setJobId] = useState<string | null>(null)
  const [vintedUrl, setVintedUrl] = useState<string | null>(item.vintedUrl ?? null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [hasCredentials, setHasCredentials] = useState(false)
  const [credentialsOpen, setCredentialsOpen] = useState(false)
  const [vintedEmail, setVintedEmail] = useState('')
  const [vintedPassword, setVintedPassword] = useState('')
  const [savingCreds, setSavingCreds] = useState(false)

  const [fieldsOpen, setFieldsOpen] = useState(false)

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json())
      .then((data) => {
        setVintedEmail(data.vintedEmail || '')
        setHasCredentials(!!(data.vintedEmail && data.vintedPassword))
      })
      .catch(() => {/* non-fatal */})
  }, [])

  // Poll for job status
  useEffect(() => {
    if (!jobId || (status !== 'queued' && status !== 'running')) return
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/publish/vinted?jobId=${jobId}`)
        if (!res.ok) return
        const data = await res.json()
        if (data.status === 'done') {
          clearInterval(interval)
          setStatus('done')
          const realUrl = data.listingUrl && data.listingUrl.includes('vinted.de') ? data.listingUrl : null
          setVintedUrl(realUrl)
          if (realUrl) {
            await fetch(`/api/items/${item.id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ vintedUrl: realUrl, status: 'published' }),
            })
            onItemUpdate({ vintedUrl: realUrl, status: 'published' })
            toast.success('Erfolgreich auf Vinted veröffentlicht!')
          } else {
            toast.success('Entwurf auf Vinted gespeichert!')
          }
        } else if (data.status === 'failed') {
          clearInterval(interval)
          setStatus('failed')
          setErrorMessage(data.error || 'Unbekannter Fehler')
          toast.error('Veröffentlichung auf Vinted fehlgeschlagen')
        } else {
          setStatus(data.status)
        }
      } catch {
        // Polling errors are non-fatal
      }
    }, 3000)
    return () => clearInterval(interval)
  }, [jobId, status, item.id, onItemUpdate])

  const saveCredentials = async () => {
    if (!vintedEmail || !vintedPassword) { toast.error('E-Mail und Passwort erforderlich'); return }
    setSavingCreds(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vintedEmail, vintedPassword }),
      })
      if (!res.ok) throw new Error()
      setHasCredentials(true)
      setCredentialsOpen(false)
      toast.success('Vinted-Zugangsdaten gespeichert')
      // Now open fields sheet to proceed with publishing
      setFieldsOpen(true)
    } catch {
      toast.error('Fehler beim Speichern der Zugangsdaten')
    } finally {
      setSavingCreds(false)
    }
  }

  const handlePublishClick = () => {
    if (!item.title || !item.description || item.price === null) {
      toast.error('Bitte Titel, Beschreibung und Preis ausfüllen')
      return
    }
    if (!hasCredentials) {
      setCredentialsOpen(true)
      return
    }
    setFieldsOpen(true)
  }

  const handleFieldsConfirm = async (fields: VintedFields) => {
    setStatus('submitting')
    setErrorMessage(null)

    try {
      const settingsRes = await fetch('/api/settings')
      if (!settingsRes.ok) throw new Error('Could not load credentials')
      const settings = await settingsRes.json()

      const res = await fetch('/api/publish/vinted', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item: {
            id: item.id,
            title: item.title,
            description: item.description,
            price: item.price,
            priceType: item.priceType,
            category: item.category,
            condition: fields.condition,
            photoKeys: item.photoKeys,
            brand: fields.brand,
            size: fields.size,
            color: fields.color,
          },
          credentials: { email: settings.vintedEmail, password: settings.vintedPassword },
          shippingMethod: settings.vintedDefaultShipping,
        }),
      })

      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setJobId(data.jobId)
      setStatus('queued')
      setFieldsOpen(false)

      // Persist Vinted fields to item
      await fetch(`/api/items/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brand: fields.brand, size: fields.size, color: fields.color }),
      })
      onItemUpdate({ brand: fields.brand, size: fields.size, color: fields.color })

      toast.info('Veröffentlichung auf Vinted gestartet – läuft im Hintergrund…')
    } catch {
      setStatus('failed')
      setErrorMessage('Verbindung zum Dienst fehlgeschlagen')
      setFieldsOpen(false)
    }
  }

  const canPublish = !!(item.title && item.description && item.price !== null)

  const initialFields: VintedFields = {
    brand: item.brand || '',
    noBrand: !item.brand,
    size: item.size || '',
    color: item.color || '',
    condition: item.condition as ItemCondition,
  }

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium">Auf Vinted veröffentlichen</h3>

      {/* Success state */}
      {(status === 'done' || vintedUrl) ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
          <div className="flex items-start gap-3">
            <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-emerald-800">
                {vintedUrl ? 'Auf Vinted veröffentlicht' : 'Entwurf gespeichert'}
              </p>
              {vintedUrl && (
                <a
                  href={vintedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-emerald-600 underline flex items-center gap-1 mt-1 truncate"
                >
                  Anzeige auf Vinted ansehen <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              )}
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="w-full border-emerald-300 text-emerald-800 hover:bg-emerald-100"
            onClick={() => { setStatus('idle'); setJobId(null); setErrorMessage(null); setVintedUrl(null) }}
          >
            <Send className="w-3 h-3 mr-2" />
            Erneut veröffentlichen
          </Button>
        </div>
      ) : status === 'failed' ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 space-y-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-destructive">Veröffentlichung fehlgeschlagen</p>
              {errorMessage && <p className="text-xs text-muted-foreground mt-1">{errorMessage}</p>}
              {jobId && (
                <a
                  href={`/api/publish/screenshot?jobId=${jobId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-primary underline mt-1 inline-block"
                >
                  Screenshot ansehen
                </a>
              )}
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={() => setStatus('idle')} className="w-full">
            Erneut versuchen
          </Button>
        </div>
      ) : status === 'queued' || status === 'running' || status === 'submitting' ? (
        <div className="rounded-xl border border-primary/20 bg-accent/30 p-4 flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-primary animate-spin shrink-0" />
          <div>
            <p className="text-sm font-medium">Wird auf Vinted veröffentlicht…</p>
            <p className="text-xs text-muted-foreground">Läuft im Hintergrund, du kannst weiterarbeiten</p>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <Button
            onClick={handlePublishClick}
            disabled={!canPublish}
            className="w-full bg-[#09B1BA] hover:bg-[#079aa2] text-white"
            size="lg"
          >
            <Send className="w-4 h-4 mr-2" />
            {hasCredentials ? 'Auf Vinted veröffentlichen' : 'Vinted-Zugangsdaten hinterlegen'}
          </Button>
          {!canPublish && (
            <p className="text-xs text-muted-foreground text-center">
              Titel, Beschreibung und Preis erforderlich
            </p>
          )}
        </div>
      )}

      {/* Vinted credentials sheet */}
      <Sheet open={credentialsOpen} onOpenChange={setCredentialsOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader className="mb-4">
            <SheetTitle className="flex items-center gap-2">
              <KeyRound className="w-4 h-4" />
              Vinted-Zugangsdaten
            </SheetTitle>
            <SheetDescription>
              Deine Daten werden verschlüsselt gespeichert und nicht weitergegeben.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-4 pb-4">
            <div>
              <Label htmlFor="vinted-email">E-Mail-Adresse</Label>
              <Input
                id="vinted-email"
                type="email"
                value={vintedEmail}
                onChange={(e) => setVintedEmail(e.target.value)}
                placeholder="deine@email.de"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="vinted-password">Passwort</Label>
              <Input
                id="vinted-password"
                type="password"
                value={vintedPassword}
                onChange={(e) => setVintedPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1"
              />
            </div>
            <Button onClick={saveCredentials} disabled={savingCreds} className="w-full">
              {savingCreds ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Speichern & weiter
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Vinted fields review sheet */}
      <VintedFieldsSheet
        open={fieldsOpen}
        onOpenChange={setFieldsOpen}
        initialFields={initialFields}
        onConfirm={handleFieldsConfirm}
        isPublishing={status === 'submitting'}
      />
    </div>
  )
}
