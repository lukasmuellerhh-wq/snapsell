'use client'

import { useState, useEffect, useRef, use } from 'react'
import { useRouter } from 'next/navigation'
import imageCompression from 'browser-image-compression'
import { normalizeImage } from '@/lib/imageUtils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { toast } from 'sonner'
import { CATEGORIES, CONDITIONS, VINTED_FASHION_CATEGORIES, type Item, type ItemCondition, type CachedPriceSuggestion } from '@/lib/types'
import { PhotoGallery } from '@/components/PhotoGallery'
import { PriceWidget } from '@/components/PriceWidget'
import { PublishSection } from '@/components/PublishSection'
import { VintedPublishSection } from '@/components/VintedPublishSection'
import { ChevronLeft, Trash2, X, Loader2, Sparkles, ImagePlus, Mic, MicOff, ChevronDown, ChevronUp, MoreVertical } from 'lucide-react'

interface AnalysisResult {
  title: string
  description: string
  category: string
  condition: ItemCondition
  tags: string[]
}

// Minimal typing for the browser SpeechRecognition API
interface SpeechRecognitionEvent {
  results: { [key: number]: { [key: number]: { transcript: string } } }
}
interface SpeechRecognitionInstance extends EventTarget {
  lang: string
  interimResults: boolean
  continuous: boolean
  start(): void
  stop(): void
  onresult: ((e: SpeechRecognitionEvent) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
}
declare const SpeechRecognition: new () => SpeechRecognitionInstance
declare const webkitSpeechRecognition: new () => SpeechRecognitionInstance

export default function ItemDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [item, setItem] = useState<Item | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [condition, setCondition] = useState<ItemCondition>('good')
  const [tags, setTags] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [price, setPrice] = useState<number | null>(null)
  const [priceType, setPriceType] = useState<'VB' | 'Festpreis' | 'Zu verschenken'>('VB')
  const [shipping, setShipping] = useState<'shipping' | 'pickup' | 'both'>('shipping')
  const [priceSuggestion, setPriceSuggestion] = useState<CachedPriceSuggestion | null>(null)
  const [photoKeys, setPhotoKeys] = useState<string[]>([])
  const [photoUrls, setPhotoUrls] = useState<string[]>([])

  // Re-analyze panel state
  const [analyzeOpen, setAnalyzeOpen] = useState(false)
  const [analyzeFiles, setAnalyzeFiles] = useState<File[]>([])
  const [analyzePreviewUrls, setAnalyzePreviewUrls] = useState<string[]>([])
  const [analyzeHints, setAnalyzeHints] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [hasSpeechSupport, setHasSpeechSupport] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)

  useEffect(() => {
    const supported = typeof window !== 'undefined' &&
      ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)
    setHasSpeechSupport(supported)
  }, [])

  useEffect(() => {
    fetch(`/api/items/${id}`)
      .then((r) => {
        if (r.status === 404) { router.replace('/'); return null }
        return r.json()
      })
      .then((data: Item | null) => {
        if (!data) return
        setItem(data)
        setTitle(data.title)
        setDescription(data.description)
        setCategory(data.category)
        setCondition(data.condition)
        setTags(data.tags)
        setPrice(data.price)
        setPriceType(data.priceType ?? 'VB')
        setShipping(data.shipping ?? 'shipping')
        setPriceSuggestion(data.priceSuggestion ?? null)
        setPhotoKeys(data.photoKeys)
        setPhotoUrls(data.photoUrls ?? [])
        setLoading(false)
      })
      .catch(() => { router.replace('/') })
  }, [id, router])

  const save = async () => {
    if (!title.trim()) { toast.error('Bitte Titel eingeben'); return }
    setSaving(true)
    try {
      const res = await fetch(`/api/items/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), description, category, condition, tags, price, priceType, shipping, priceSuggestion }),
      })
      if (!res.ok) throw new Error()
      const updated: Item = await res.json()
      setItem(updated)
      toast.success('Gespeichert')
    } catch {
      toast.error('Fehler beim Speichern')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    const res = await fetch(`/api/items/${id}`, { method: 'DELETE' })
    if (!res.ok) { toast.error('Fehler beim Löschen'); return }
    toast.success('Artikel gelöscht')
    router.replace('/')
  }

  const handlePhotoKeysChange = (keys: string[], urls: string[]) => {
    setPhotoKeys(keys)
    setPhotoUrls(urls)
  }

  const addTag = () => {
    const t = tagInput.trim()
    if (t && !tags.includes(t) && tags.length < 8) setTags((p) => [...p, t])
    setTagInput('')
  }

  // ── Re-analyze helpers ─────────────────────────────────────────────────────

  const addAnalyzeFiles = (files: FileList | null) => {
    if (!files) return
    const remaining = 3 - analyzeFiles.length
    const newFiles = Array.from(files).slice(0, remaining)
    if (newFiles.length === 0) { toast.warning('Maximal 3 Fotos'); return }
    setAnalyzeFiles((p) => [...p, ...newFiles])
    setAnalyzePreviewUrls((p) => [...p, ...newFiles.map((f) => URL.createObjectURL(f))])
  }

  const removeAnalyzeFile = (i: number) => {
    URL.revokeObjectURL(analyzePreviewUrls[i])
    setAnalyzeFiles((p) => p.filter((_, j) => j !== i))
    setAnalyzePreviewUrls((p) => p.filter((_, j) => j !== i))
  }

  const toggleRecording = () => {
    if (isRecording) { recognitionRef.current?.stop(); setIsRecording(false); return }
    const SR = (typeof SpeechRecognition !== 'undefined' ? SpeechRecognition : webkitSpeechRecognition)
    const rec = new SR()
    rec.lang = 'de-DE'; rec.interimResults = false; rec.continuous = false
    rec.onresult = (e: SpeechRecognitionEvent) =>
      setAnalyzeHints((p) => p ? `${p} ${e.results[0][0].transcript}` : e.results[0][0].transcript)
    rec.onend = () => setIsRecording(false)
    rec.onerror = () => { setIsRecording(false); toast.error('Spracheingabe fehlgeschlagen') }
    recognitionRef.current = rec
    rec.start(); setIsRecording(true)
  }

  const runReAnalysis = async () => {
    if (analyzeFiles.length === 0) { toast.error('Bitte mindestens ein Foto auswählen'); return }
    setAnalyzing(true)
    try {
      const formData = new FormData()
      for (const file of analyzeFiles) {
        const normalized = await normalizeImage(file)
        const compressed = await imageCompression(normalized, {
          maxSizeMB: 0.5, maxWidthOrHeight: 1024, useWebWorker: true,
          fileType: 'image/jpeg', initialQuality: 0.8,
        })
        formData.append('images', compressed, 'image.jpg')
      }
      if (analyzeHints.trim()) formData.append('hints', analyzeHints.trim())

      const res = await fetch('/api/analyze', { method: 'POST', body: formData })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data: AnalysisResult = await res.json()

      setTitle(data.title || title)
      setDescription(data.description || description)
      setCategory(data.category || category)
      setCondition(data.condition || condition)
      setTags(data.tags?.length ? data.tags : tags)

      // Upload the re-analysis photos as additional listing photos
      for (const file of analyzeFiles) {
        const normalized = await normalizeImage(file)
        const compressed = await imageCompression(normalized, {
          maxSizeMB: 5, maxWidthOrHeight: 1920, useWebWorker: true,
          fileType: 'image/jpeg', initialQuality: 0.85,
        })
        const fd = new FormData()
        fd.append('file', compressed, 'photo.jpg')
        const photoRes = await fetch(`/api/items/${id}/photos`, { method: 'POST', body: fd })
        if (photoRes.ok) {
          const { key, url } = await photoRes.json()
          setPhotoKeys((p) => [...p, key])
          setPhotoUrls((p) => [...p, url])
        }
      }

      toast.success('Felder wurden von der KI aktualisiert')
      setAnalyzeOpen(false)
      setAnalyzeFiles([])
      setAnalyzePreviewUrls([])
      setAnalyzeHints('')
    } catch {
      toast.error('KI-Analyse fehlgeschlagen')
    } finally {
      setAnalyzing(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    )
  }

  if (!item) return null

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-base font-semibold truncate max-w-[200px]">{item.title || 'Artikel'}</h1>
          <AlertDialog>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon">
                  <MoreVertical className="w-5 h-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <AlertDialogTrigger asChild>
                  <DropdownMenuItem className="text-destructive focus:text-destructive focus:bg-destructive/10">
                    <Trash2 className="w-4 h-4 mr-2" />
                    Artikel löschen
                  </DropdownMenuItem>
                </AlertDialogTrigger>
              </DropdownMenuContent>
            </DropdownMenu>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Artikel löschen?</AlertDialogTitle>
                <AlertDialogDescription>
                  Der Artikel und alle Fotos werden unwiderruflich gelöscht.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                  Löschen
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </header>

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-5 pb-28 space-y-6">

        {/* Photos */}
        <PhotoGallery
          itemId={id}
          photoKeys={photoKeys}
          photoUrls={photoUrls}
          onPhotoKeysChange={handlePhotoKeysChange}
        />

        {/* Re-analyze with new photos */}
        <div className="rounded-xl border border-border">
          <button
            className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-left"
            onClick={() => setAnalyzeOpen((o) => !o)}
          >
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              KI-Analyse erneut ausführen
            </span>
            {analyzeOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </button>

          {analyzeOpen && (
            <div className="px-4 pb-4 space-y-4 border-t border-border pt-4">
              {/* Photo picker */}
              <div className="grid grid-cols-4 gap-2">
                {analyzePreviewUrls.map((url, i) => (
                  <div key={i} className="relative aspect-square rounded-lg overflow-hidden bg-muted">
                    <img src={url} alt="" className="w-full h-full object-cover" />
                    <button
                      onClick={() => removeAnalyzeFile(i)}
                      className="absolute top-0.5 right-0.5 bg-black/60 rounded-full p-0.5 text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {analyzeFiles.length < 3 && (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="aspect-square rounded-lg border-2 border-dashed border-border flex flex-col items-center justify-center gap-1 text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                  >
                    <ImagePlus className="w-5 h-5" />
                    <span className="text-xs">Foto</span>
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                multiple
                capture="environment"
                className="hidden"
                onChange={(e) => addAnalyzeFiles(e.target.files)}
              />

              {/* Hints */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-muted-foreground">Hinweise für die KI (optional)</Label>
                  {hasSpeechSupport && (
                    <Button
                      variant={isRecording ? 'destructive' : 'ghost'}
                      size="icon"
                      className="h-6 w-6"
                      onClick={toggleRecording}
                    >
                      {isRecording ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                    </Button>
                  )}
                </div>
                <Textarea
                  value={analyzeHints}
                  onChange={(e) => setAnalyzeHints(e.target.value)}
                  placeholder={isRecording ? '🎙 Sprich jetzt…' : 'z.B. „Kratzer oben links, Ladekabel dabei"'}
                  rows={2}
                  className="resize-none text-sm"
                />
              </div>

              <Button
                onClick={runReAnalysis}
                disabled={analyzing || analyzeFiles.length === 0}
                size="sm"
                className="w-full"
              >
                {analyzing
                  ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Analysiert…</>
                  : <><Sparkles className="w-4 h-4 mr-2" />Felder aktualisieren</>}
              </Button>
            </div>
          )}
        </div>

        <Separator />

        {/* Item details */}
        <div className="space-y-4">
          <div>
            <Label htmlFor="title">Titel <span className="text-destructive">*</span></Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={60}
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1 text-right">{title.length}/60</p>
          </div>

          <div>
            <Label htmlFor="desc">Beschreibung</Label>
            <Textarea
              id="desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={6}
              className="mt-1 resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Kategorie</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Wählen…" /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Zustand</Label>
              <Select value={condition} onValueChange={(v) => setCondition(v as ItemCondition)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CONDITIONS.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label>Tags</Label>
            <div className="flex gap-2 mt-1">
              <Input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag() } }}
                placeholder="Tag hinzufügen…"
              />
              <Button type="button" variant="outline" onClick={addTag} disabled={tags.length >= 8}>Hinzufügen</Button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {tags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="cursor-pointer" onClick={() => setTags((p) => p.filter((t) => t !== tag))}>
                    {tag} <X className="w-3 h-3 ml-1" />
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>

        <Separator />

        {/* Price */}
        <PriceWidget
          title={title}
          category={category}
          condition={condition}
          price={price}
          onPriceChange={setPrice}
          initialSuggestion={priceSuggestion}
          onSuggestionChange={setPriceSuggestion}
        />

        {/* Price type */}
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">Preisart</p>
          <div className="flex gap-2">
            {(['VB', 'Festpreis', 'Zu verschenken'] as const).map((pt) => (
              <button
                key={pt}
                type="button"
                onClick={() => setPriceType(pt)}
                className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  priceType === pt
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background text-muted-foreground border-border hover:border-foreground'
                }`}
              >
                {pt}
              </button>
            ))}
          </div>
        </div>

        {/* Shipping */}
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">Versand</p>
          <div className="flex gap-2">
            {([
              { value: 'shipping', label: 'Versand' },
              { value: 'both', label: 'Beides' },
              { value: 'pickup', label: 'Abholung' },
            ] as const).map(({ value, label }) => (
              <button
                key={value}
                type="button"
                onClick={() => setShipping(value)}
                className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  shipping === value
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background text-muted-foreground border-border hover:border-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <Separator />

        {/* Publish */}
        {item && (
          <PublishSection
            item={{ ...item, title, description, category, condition, tags, price, priceType, photoKeys }}
            onItemUpdate={(updates) => setItem((prev) => prev ? { ...prev, ...updates } : prev)}
          />
        )}

        {/* Vinted publish — only shown for fashion categories */}
        {item && VINTED_FASHION_CATEGORIES.includes(category) && (
          <>
            <Separator />
            <VintedPublishSection
              item={{ ...item, title, description, category, condition, tags, price, priceType, photoKeys }}
              photoUrls={photoUrls}
              onItemUpdate={(updates) => setItem((prev) => prev ? { ...prev, ...updates } : prev)}
            />
          </>
        )}
      </main>

      {/* Save button */}
      <div className="fixed bottom-0 left-0 right-0 bg-background/90 backdrop-blur-md border-t border-border p-4">
        <div className="max-w-2xl mx-auto">
          <Button onClick={save} disabled={saving || !title.trim()} size="lg" className="w-full rounded-full">
            {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
            Änderungen speichern
          </Button>
        </div>
      </div>
    </div>
  )
}
