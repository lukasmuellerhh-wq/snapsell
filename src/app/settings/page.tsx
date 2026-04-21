'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { toast } from 'sonner'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { VINTED_SHIPPING_OPTIONS } from '@/lib/types'
import { ChevronLeft, MapPin, KeyRound, Eye, EyeOff, Loader2, LogOut } from 'lucide-react'

export default function SettingsPage() {
  const router = useRouter()
  const [postcode, setPostcode] = useState('')
  const [city, setCity] = useState('')
  const [kaEmail, setKaEmail] = useState('')
  const [kaPassword, setKaPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [hasSavedPassword, setHasSavedPassword] = useState(false)
  const [vintedEmail, setVintedEmail] = useState('')
  const [vintedPassword, setVintedPassword] = useState('')
  const [showVintedPassword, setShowVintedPassword] = useState(false)
  const [hasSavedVintedPassword, setHasSavedVintedPassword] = useState(false)
  const [vintedDefaultShipping, setVintedDefaultShipping] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json())
      .then(async (data) => {
        setPostcode(data.postcode ?? '')
        setCity(data.city ?? '')
        setKaEmail(data.kaEmail ?? '')
        setHasSavedPassword(!!data.kaPassword)
        if (data.kaPassword) {
          setKaPassword(data.kaPassword)
        }
        setVintedEmail(data.vintedEmail ?? '')
        setHasSavedVintedPassword(!!data.vintedPassword)
        if (data.vintedPassword) {
          setVintedPassword(data.vintedPassword)
        }
        setVintedDefaultShipping(data.vintedDefaultShipping ?? '')
      })
      .catch(() => toast.error('Einstellungen konnten nicht geladen werden'))
      .finally(() => setLoading(false))
  }, [])

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postcode,
          city,
          kaEmail,
          ...(kaPassword && kaPassword !== '••••••••' ? { kaPassword } : {}),
          vintedEmail,
          ...(vintedPassword && vintedPassword !== '••••••••' ? { vintedPassword } : {}),
          vintedDefaultShipping,
        }),
      })

      if (!res.ok) throw new Error()
      toast.success('Einstellungen gespeichert')
    } catch {
      toast.error('Fehler beim Speichern')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-base font-semibold">Einstellungen</h1>
        </div>
      </header>

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-6 pb-28 space-y-8">

        {/* Location */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <MapPin className="w-4 h-4 text-muted-foreground" />
            Standort
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="postcode">Postleitzahl</Label>
              <Input
                id="postcode"
                value={postcode}
                onChange={(e) => setPostcode(e.target.value)}
                placeholder="12345"
                maxLength={5}
                disabled={loading}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="city">Stadt</Label>
              <Input
                id="city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Berlin"
                disabled={loading}
                className="mt-1"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Wird beim Veröffentlichen auf Kleinanzeigen automatisch verwendet.
          </p>
        </section>

        <Separator />

        {/* Kleinanzeigen credentials */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <KeyRound className="w-4 h-4 text-muted-foreground" />
              Kleinanzeigen-Konto
            </div>
            {hasSavedPassword && (
              <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                Gespeichert
              </span>
            )}
          </div>
          <div className="space-y-3">
            <div>
              <Label htmlFor="ka-email">E-Mail-Adresse</Label>
              <Input
                id="ka-email"
                type="email"
                value={kaEmail}
                onChange={(e) => setKaEmail(e.target.value)}
                placeholder="deine@email.de"
                disabled={loading}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="ka-pw">Passwort</Label>
              <div className="relative mt-1">
                <Input
                  id="ka-pw"
                  type={showPassword ? 'text' : 'password'}
                  value={kaPassword}
                  onChange={(e) => setKaPassword(e.target.value)}
                  placeholder={hasSavedPassword ? '••••••••' : 'Passwort eingeben'}
                  disabled={loading}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Zugangsdaten werden verschlüsselt gespeichert und niemals an Dritte übermittelt.
          </p>
        </section>

        <Separator />

        {/* Vinted credentials */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <KeyRound className="w-4 h-4 text-muted-foreground" />
              Vinted-Konto
            </div>
            {hasSavedVintedPassword && (
              <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                Gespeichert
              </span>
            )}
          </div>
          <div className="space-y-3">
            <div>
              <Label htmlFor="vinted-email">E-Mail-Adresse</Label>
              <Input
                id="vinted-email"
                type="email"
                value={vintedEmail}
                onChange={(e) => setVintedEmail(e.target.value)}
                placeholder="deine@email.de"
                disabled={loading}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="vinted-pw">Passwort</Label>
              <div className="relative mt-1">
                <Input
                  id="vinted-pw"
                  type={showVintedPassword ? 'text' : 'password'}
                  value={vintedPassword}
                  onChange={(e) => setVintedPassword(e.target.value)}
                  placeholder={hasSavedVintedPassword ? '••••••••' : 'Passwort eingeben'}
                  disabled={loading}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowVintedPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showVintedPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <Label htmlFor="vinted-shipping">Standard-Versandmethode</Label>
              <Select value={vintedDefaultShipping} onValueChange={setVintedDefaultShipping} disabled={loading}>
                <SelectTrigger id="vinted-shipping" className="mt-1">
                  <SelectValue placeholder="Versandmethode wählen…" />
                </SelectTrigger>
                <SelectContent>
                  {VINTED_SHIPPING_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Wird beim Veröffentlichen auf Vinted automatisch verwendet. Wird für Kleidung & Accessoires angezeigt.
          </p>
        </section>

        <Separator />

        {/* Account */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <LogOut className="w-4 h-4 text-muted-foreground" />
            Konto
          </div>
          <Button
            variant="outline"
            className="w-full text-destructive border-destructive/30 hover:bg-destructive/5"
            onClick={() => signOut({ callbackUrl: '/login' })}
          >
            <LogOut className="w-4 h-4 mr-2" />
            Abmelden
          </Button>
        </section>
      </main>

      <div className="fixed bottom-0 left-0 right-0 bg-background/90 backdrop-blur-md border-t border-border p-4">
        <div className="max-w-2xl mx-auto">
          <Button onClick={handleSave} disabled={saving || loading} size="lg" className="w-full rounded-full">
            {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
            Einstellungen speichern
          </Button>
        </div>
      </div>
    </div>
  )
}
