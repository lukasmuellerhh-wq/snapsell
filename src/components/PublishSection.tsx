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
import type { Item } from '@/lib/types'
import { ExternalLink, Loader2, CheckCircle, AlertCircle, Send } from 'lucide-react'

type JobStatus = 'idle' | 'submitting' | 'queued' | 'running' | 'done' | 'failed'

interface PublishSectionProps {
  item: Item
  onItemUpdate: (updates: Partial<Item>) => void
}

export function PublishSection({ item, onItemUpdate }: PublishSectionProps) {
  const [status, setStatus] = useState<JobStatus>('idle')
  const [jobId, setJobId] = useState<string | null>(null)
  const [listingUrl, setListingUrl] = useState<string | null>(item.publishedUrl)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [credentialsOpen, setCredentialsOpen] = useState(false)
  const [kaEmail, setKaEmail] = useState('')
  const [kaPassword, setKaPassword] = useState('')
  const [savingCreds, setSavingCreds] = useState(false)
  const [hasCredentials, setHasCredentials] = useState(false)

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json())
      .then((data) => {
        setKaEmail(data.kaEmail || '')
        setHasCredentials(!!(data.kaEmail && data.kaPassword))
      })
      .catch(() => {/* non-fatal */})
  }, [])

  // Poll for job status
  useEffect(() => {
    if (!jobId || (status !== 'queued' && status !== 'running')) return
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/publish/kleinanzeigen?jobId=${jobId}`)
        if (!res.ok) return
        const data = await res.json()
        if (data.status === 'done') {
          clearInterval(interval)
          setStatus('done')
          // Only treat as a real listing URL if it looks like a KA listing page
          const realUrl = data.listingUrl && data.listingUrl.includes('kleinanzeigen.de/s-anzeige')
            ? data.listingUrl : null
          setListingUrl(realUrl)
          // Only persist the URL to the DB if we got a real listing URL back
          if (realUrl) {
            await fetch(`/api/items/${item.id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ publishedUrl: realUrl, status: 'published' }),
            })
            onItemUpdate({ publishedUrl: realUrl, status: 'published' })
            toast.success('Erfolgreich auf Kleinanzeigen veröffentlicht!')
          } else {
            toast.success('Entwurf gespeichert!')
          }
        } else if (data.status === 'failed') {
          clearInterval(interval)
          setStatus('failed')
          setErrorMessage(data.error || 'Unbekannter Fehler')
          toast.error('Veröffentlichung fehlgeschlagen')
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
    if (!kaEmail || !kaPassword) { toast.error('E-Mail und Passwort erforderlich'); return }
    setSavingCreds(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kaEmail, kaPassword }),
      })
      if (!res.ok) throw new Error()
      setHasCredentials(true)
      setCredentialsOpen(false)
      toast.success('Zugangsdaten gespeichert')
    } catch {
      toast.error('Fehler beim Speichern der Zugangsdaten')
    } finally {
      setSavingCreds(false)
    }
  }

  const publish = async () => {
    if (!hasCredentials) { setCredentialsOpen(true); return }
    if (!item.title || !item.description || item.price === null) {
      toast.error('Bitte Titel, Beschreibung und Preis ausfüllen')
      return
    }

    setStatus('submitting')
    setErrorMessage(null)

    try {
      // Fetch credentials from server (no client-side crypto required)
      const settingsRes = await fetch('/api/settings')
      if (!settingsRes.ok) throw new Error('Could not load credentials')
      const settings = await settingsRes.json()

      const res = await fetch('/api/publish/kleinanzeigen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item: {
            id: item.id,
            title: item.title,
            description: item.description,
            price: item.price,
            priceType: item.priceType,
            shipping: item.shipping,
            category: item.category,
            condition: item.condition,
            photoKeys: item.photoKeys,  // server reconstructs full S3 key using userId + itemId
          },
          credentials: { email: settings.kaEmail, password: settings.kaPassword },
        }),
      })

      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setJobId(data.jobId)
      setStatus('queued')
      toast.info('Veröffentlichung gestartet – läuft im Hintergrund…')
    } catch {
      setStatus('failed')
      setErrorMessage('Verbindung zum Dienst fehlgeschlagen')
    }
  }

  const copyFallback = () => {
    const text = `${item.title}\n\n${item.description}\n\nPreis: €${item.price?.toFixed(2)}`
    navigator.clipboard.writeText(text)
    toast.success('Inhalt in Zwischenablage kopiert')
    window.open('https://www.kleinanzeigen.de/anzeige/aufgeben', '_blank')
  }

  const canPublish = !!(item.title && item.description && item.price !== null)

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium">Veröffentlichen</h3>

      {/* Success state */}
      {(status === 'done' || listingUrl) ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
          <div className="flex items-start gap-3">
            <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-emerald-800">
                {listingUrl ? 'Auf Kleinanzeigen veröffentlicht' : 'Entwurf gespeichert'}
              </p>
              {listingUrl && (
                <a
                  href={listingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-emerald-600 underline flex items-center gap-1 mt-1 truncate"
                >
                  Anzeige ansehen <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              )}
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="w-full border-emerald-300 text-emerald-800 hover:bg-emerald-100"
            onClick={() => { setStatus('idle'); setJobId(null); setErrorMessage(null); setListingUrl(null) }}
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
                <p className="text-xs text-muted-foreground mt-1 font-mono">
                  Job-ID:{' '}
                  <a
                    href={`http://localhost:4000/jobs/${jobId}/screenshot`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-primary"
                  >
                    Screenshot ansehen
                  </a>
                  {' '}({jobId.slice(0, 8)}…)
                </p>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setStatus('idle')} className="flex-1">
              Erneut versuchen
            </Button>
            <Button size="sm" variant="ghost" onClick={copyFallback} className="flex-1">
              Manuell öffnen
            </Button>
          </div>
        </div>
      ) : status === 'queued' || status === 'running' || status === 'submitting' ? (
        <div className="rounded-xl border border-primary/20 bg-accent/30 p-4 flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-primary animate-spin shrink-0" />
          <div>
            <p className="text-sm font-medium">Wird veröffentlicht…</p>
            <p className="text-xs text-muted-foreground">Läuft im Hintergrund, du kannst weiterarbeiten</p>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <Button
            onClick={publish}
            disabled={!canPublish}
            className="w-full"
            size="lg"
          >
            <Send className="w-4 h-4 mr-2" />
            {hasCredentials ? 'Auf Kleinanzeigen veröffentlichen' : 'Zugangsdaten eingeben & veröffentlichen'}
          </Button>
          {!canPublish && (
            <p className="text-xs text-muted-foreground text-center">
              Titel, Beschreibung und Preis erforderlich
            </p>
          )}
        </div>
      )}

      {/* Credentials sheet */}
      <Sheet open={credentialsOpen} onOpenChange={setCredentialsOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader className="mb-4">
            <SheetTitle>Kleinanzeigen-Zugangsdaten</SheetTitle>
            <SheetDescription>
              Deine Daten werden verschlüsselt nur auf diesem Gerät gespeichert.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="ka-email">E-Mail-Adresse</Label>
              <Input
                id="ka-email"
                type="email"
                value={kaEmail}
                onChange={(e) => setKaEmail(e.target.value)}
                placeholder="deine@email.de"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="ka-password">Passwort</Label>
              <Input
                id="ka-password"
                type="password"
                value={kaPassword}
                onChange={(e) => setKaPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1"
              />
            </div>
            <Button onClick={saveCredentials} disabled={savingCreds} className="w-full">
              {savingCreds ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Speichern & veröffentlichen
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
