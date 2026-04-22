'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import imageCompression from 'browser-image-compression'
import { normalizeImage } from '@/lib/imageUtils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Progress } from '@/components/ui/progress'
import { toast } from 'sonner'
import { CATEGORIES, CONDITIONS, type ItemCondition } from '@/lib/types'
import { PriceWidget } from '@/components/PriceWidget'
import { Camera, ImagePlus, X, Sparkles, ChevronLeft, Loader2, AlertCircle, Mic, MicOff } from 'lucide-react'

type Step = 'capture' | 'analyzing' | 'review'

interface AnalysisResult {
  title: string
  titleOptions?: string[]
  description: string
  category: string
  condition: ItemCondition
  tags: string[]
  brand?: string | null
  size?: string | null
  color?: string | null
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

export default function NewItemPage() {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [step, setStep] = useState<Step>('capture')
  const [analysisFiles, setAnalysisFiles] = useState<File[]>([])
  const [previewUrls, setPreviewUrls] = useState<string[]>([])
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null)
  const [analysisFailed, setAnalysisFailed] = useState(false)

  // Capture step state
  const [shipping, setShipping] = useState<'shipping' | 'pickup' | 'both'>('pickup')
  const [hints, setHints] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [hasSpeechSupport, setHasSpeechSupport] = useState(false)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)

  // Review form state
  const [titleOptions, setTitleOptions] = useState<string[]>([])
  const [selectedTitleIndex, setSelectedTitleIndex] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [condition, setCondition] = useState<ItemCondition>('good')
  const [tags, setTags] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [price, setPrice] = useState<number | null>(null)
  const [brand, setBrand] = useState<string | null>(null)
  const [size, setSize] = useState<string | null>(null)
  const [color, setColor] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Check for SpeechRecognition support once on mount
  useEffect(() => {
    const supported = typeof window !== 'undefined' &&
      ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)
    setHasSpeechSupport(supported)
  }, [])

  const toggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop()
      setIsRecording(false)
      return
    }

    const SR = (typeof SpeechRecognition !== 'undefined' ? SpeechRecognition : webkitSpeechRecognition)
    const recognition = new SR()
    recognition.lang = 'de-DE'
    recognition.interimResults = false
    recognition.continuous = false

    recognition.onresult = (e: SpeechRecognitionEvent) => {
      const transcript = e.results[0][0].transcript
      setHints((prev) => prev ? `${prev} ${transcript}` : transcript)
    }
    recognition.onend = () => setIsRecording(false)
    recognition.onerror = () => { setIsRecording(false); toast.error('Spracheingabe fehlgeschlagen') }

    recognitionRef.current = recognition
    recognition.start()
    setIsRecording(true)
  }

  const addFiles = useCallback((files: FileList | null) => {
    if (!files) return
    const remaining = 3 - analysisFiles.length
    const newFiles = Array.from(files).slice(0, remaining)
    if (newFiles.length === 0) { toast.warning('Maximal 3 Fotos für die KI-Analyse erlaubt'); return }
    setAnalysisFiles((prev) => [...prev, ...newFiles])
    setPreviewUrls((prev) => [...prev, ...newFiles.map((f) => URL.createObjectURL(f))])
  }, [analysisFiles.length])

  const removeFile = (index: number) => {
    URL.revokeObjectURL(previewUrls[index])
    setAnalysisFiles((prev) => prev.filter((_, i) => i !== index))
    setPreviewUrls((prev) => prev.filter((_, i) => i !== index))
  }

  const runAnalysis = async () => {
    if (analysisFiles.length === 0) { toast.error('Bitte mindestens ein Foto hinzufügen'); return }
    setStep('analyzing')
    setAnalysisFailed(false)

    try {
      const formData = new FormData()
      for (const file of analysisFiles) {
        const normalized = await normalizeImage(file)
        const compressed = await imageCompression(normalized, {
          maxSizeMB: 0.5, maxWidthOrHeight: 1024, useWebWorker: true,
          fileType: 'image/jpeg', initialQuality: 0.8,
        })
        formData.append('images', compressed, 'image.jpg')
      }
      if (hints.trim()) formData.append('hints', hints.trim())
      formData.append('shipping', shipping)

      const res = await fetch('/api/analyze', { method: 'POST', body: formData })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data: AnalysisResult = await res.json()

      setAnalysisResult(data)
      const opts = (data.titleOptions ?? [data.title]).filter(Boolean) as string[]
      setTitleOptions(opts)
      setSelectedTitleIndex(opts.length > 0 ? 0 : null)
      setTitle(opts[0] ?? data.title ?? '')
      setDescription(data.description || '')
      setCategory(data.category || '')
      setCondition(data.condition || 'good')
      setTags(data.tags || [])
      setBrand(data.brand ?? null)
      setSize(data.size ?? null)
      setColor(data.color ?? null)
      setStep('review')
    } catch {
      setAnalysisFailed(true)
      setStep('review')
      toast.error('KI-Analyse fehlgeschlagen. Bitte Felder manuell ausfüllen.')
    }
  }

  const addTag = () => {
    const t = tagInput.trim()
    if (t && !tags.includes(t) && tags.length < 8) setTags((prev) => [...prev, t])
    setTagInput('')
  }

  const saveItem = async () => {
    if (!title.trim()) { toast.error('Bitte einen Titel eingeben'); return }
    setSaving(true)
    try {
      const createRes = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(), description, category, condition, tags,
          price, currency: 'EUR', status: 'draft', shipping,
          brand, size, color,
        }),
      })
      if (!createRes.ok) throw new Error(`Create failed: ${createRes.status}`)
      const item = await createRes.json()

      for (const file of analysisFiles) {
        const normalized = await normalizeImage(file)
        const compressed = await imageCompression(normalized, {
          maxSizeMB: 5, maxWidthOrHeight: 1920, useWebWorker: true,
          fileType: 'image/jpeg', initialQuality: 0.85,
        })
        const fd = new FormData()
        fd.append('file', compressed, 'photo.jpg')
        await fetch(`/api/items/${item.id}/photos`, { method: 'POST', body: fd })
      }

      toast.success('Artikel gespeichert!')
      router.push(`/items/${item.id}`)
    } catch {
      toast.error('Fehler beim Speichern. Bitte erneut versuchen.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.back()} disabled={step === 'analyzing'}>
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-base font-semibold">
            {step === 'capture' && 'Fotos & Hinweise'}
            {step === 'analyzing' && 'Wird analysiert…'}
            {step === 'review' && 'Artikel prüfen & speichern'}
          </h1>
          <span className="ml-auto text-xs text-muted-foreground">
            {step === 'capture' && 'Schritt 1 von 3'}
            {step === 'analyzing' && 'Schritt 2 von 3'}
            {step === 'review' && 'Schritt 3 von 3'}
          </span>
        </div>
        <div className="max-w-2xl mx-auto px-4 pb-2">
          <Progress value={step === 'capture' ? 33 : step === 'analyzing' ? 66 : 100} className="h-1" />
        </div>
      </header>

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-6 pb-28">

        {/* ── Step 1: Photo capture + hints ── */}
        {step === 'capture' && (
          <div className="space-y-6">
            {/* Photos */}
            <div className="space-y-3">
              <div>
                <h2 className="text-base font-semibold mb-0.5">Fotos</h2>
                <p className="text-sm text-muted-foreground">
                  1–3 klare Fotos auswählen. Die KI erkennt den Artikel automatisch.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {previewUrls.map((url, i) => (
                  <div key={i} className="relative aspect-square rounded-xl overflow-hidden bg-muted">
                    <img src={url} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />
                    <button
                      onClick={() => removeFile(i)}
                      className="absolute top-1 right-1 bg-black/60 rounded-full p-0.5 text-white"
                      aria-label="Entfernen"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {analysisFiles.length < 3 && (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="aspect-square rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-1 text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                  >
                    <ImagePlus className="w-6 h-6" />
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
                onChange={(e) => addFiles(e.target.files)}
              />
            </div>

            {/* Hints */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold mb-0.5">Hinweise (optional)</h2>
                  <p className="text-sm text-muted-foreground">
                    Wichtige Details für die KI: Zustand, Besonderheiten, Zubehör…
                  </p>
                </div>
                {hasSpeechSupport && (
                  <Button
                    variant={isRecording ? 'destructive' : 'outline'}
                    size="icon"
                    onClick={toggleRecording}
                    className="shrink-0 ml-3"
                    title={isRecording ? 'Aufnahme stoppen' : 'Per Sprache eingeben'}
                  >
                    {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </Button>
                )}
              </div>
              <Textarea
                value={hints}
                onChange={(e) => setHints(e.target.value)}
                placeholder={isRecording ? '🎙 Sprich jetzt…' : 'z.B. „Kleiner Kratzer links, Originalverpackung, voll funktionsfähig"'}
                rows={3}
                className="resize-none text-sm"
              />
              {isRecording && (
                <p className="text-xs text-destructive flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-destructive animate-pulse inline-block" />
                  Aufnahme läuft — tippe zum Stoppen auf das Mikrofon-Symbol
                </p>
              )}
            </div>

            {/* Shipping */}
            <div className="space-y-2">
              <div>
                <h2 className="text-base font-semibold mb-0.5">Versand</h2>
                <p className="text-sm text-muted-foreground">Wie soll der Käufer den Artikel bekommen?</p>
              </div>
              <div className="flex gap-2">
                {([
                  { value: 'pickup', label: 'Abholung' },
                  { value: 'both', label: 'Beides' },
                  { value: 'shipping', label: 'Versand' },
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

            {/* CTAs */}
            <div className="flex flex-col gap-3 pt-2">
              <Button
                onClick={runAnalysis}
                disabled={analysisFiles.length === 0}
                size="lg"
                className="w-full rounded-full"
              >
                <Sparkles className="w-4 h-4 mr-2" />
                KI-Analyse starten
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={() => setStep('review')}
              >
                Überspringen — manuell ausfüllen
              </Button>
            </div>
          </div>
        )}

        {/* ── Step 2: Analyzing ── */}
        {step === 'analyzing' && (
          <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-6">
            <div className="w-20 h-20 rounded-full bg-accent flex items-center justify-center">
              <Loader2 className="w-10 h-10 text-primary animate-spin" />
            </div>
            <div>
              <h2 className="text-lg font-semibold mb-2">KI analysiert deinen Artikel…</h2>
              <p className="text-sm text-muted-foreground max-w-xs">
                Titel, Beschreibung, Kategorie und Zustand werden automatisch erkannt.
              </p>
              <p className="text-xs text-muted-foreground/60 mt-2">Dauert etwa 15 Sekunden</p>
            </div>
          </div>
        )}

        {/* ── Step 3: Review + save ── */}
        {step === 'review' && (
          <div className="space-y-5">
            {analysisFailed && (
              <div className="flex items-start gap-3 p-3 bg-destructive/10 text-destructive rounded-lg text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>KI-Analyse nicht möglich. Bitte Felder manuell ausfüllen.</span>
              </div>
            )}

            {analysisResult && !analysisFailed && (
              <div className="flex items-center gap-2 p-3 bg-accent rounded-lg text-sm text-accent-foreground">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Felder wurden von der KI ausgefüllt — bitte prüfen und anpassen.</span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <Label htmlFor="title">Titel <span className="text-destructive">*</span></Label>
                {titleOptions.length > 1 && (
                  <div className="flex flex-col gap-2 mt-2 mb-3">
                    {titleOptions.map((opt, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => { setSelectedTitleIndex(i); setTitle(opt) }}
                        className={`w-full text-left px-3 py-2.5 rounded-lg border text-sm transition-colors ${
                          selectedTitleIndex === i
                            ? 'border-primary bg-primary/5 text-primary font-medium'
                            : 'border-border bg-background text-foreground hover:border-primary/50 hover:bg-accent'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => { setTitle(e.target.value); setSelectedTitleIndex(null) }}
                  placeholder="z.B. iPhone 13 Pro 256GB Space Grau"
                  maxLength={60}
                  className="mt-1"
                />
                <p className="text-xs text-muted-foreground mt-1 text-right">{title.length}/60</p>
              </div>

              <div>
                <Label htmlFor="description">Beschreibung</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Beschreibe den Artikel…"
                  rows={5}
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

              {/* Price — available at creation */}
              <PriceWidget
                title={title}
                category={category}
                condition={condition}
                price={price}
                onPriceChange={setPrice}
              />
            </div>
          </div>
        )}
      </main>

      {/* Sticky bottom CTA */}
      {step === 'review' && (
        <div className="fixed bottom-0 left-0 right-0 bg-background/90 backdrop-blur-md border-t border-border p-4 safe-area-bottom">
          <div className="max-w-2xl mx-auto">
            <Button
              onClick={saveItem}
              disabled={saving || !title.trim()}
              size="lg"
              className="w-full rounded-full"
            >
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Artikel speichern
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
