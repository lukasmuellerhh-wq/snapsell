'use client'

import { useState, useEffect, use } from 'react'
import { useRouter } from 'next/navigation'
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
import { toast } from 'sonner'
import { CATEGORIES, CONDITIONS, type Item, type ItemCondition } from '@/lib/types'
import { PhotoGallery } from '@/components/PhotoGallery'
import { PriceWidget } from '@/components/PriceWidget'
import { PublishSection } from '@/components/PublishSection'
import { ChevronLeft, Trash2, X, Loader2 } from 'lucide-react'

export default function ItemDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()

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
  const [photoKeys, setPhotoKeys] = useState<string[]>([])
  const [photoUrls, setPhotoUrls] = useState<string[]>([])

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
        body: JSON.stringify({ title: title.trim(), description, category, condition, tags, price }),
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    )
  }

  if (!item) return null

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-border">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-base font-semibold truncate max-w-[200px]">{item.title || 'Artikel'}</h1>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                <Trash2 className="w-5 h-5" />
              </Button>
            </AlertDialogTrigger>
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
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Wählen…" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Zustand</Label>
              <Select value={condition} onValueChange={(v) => setCondition(v as ItemCondition)}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONDITIONS.map((c) => (
                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                  ))}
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
              <Button type="button" variant="outline" onClick={addTag} disabled={tags.length >= 8}>+</Button>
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
        />

        <Separator />

        {/* Publish */}
        {item && (
          <PublishSection
            item={{ ...item, title, description, category, condition, tags, price, photoKeys }}
            onItemUpdate={(updates) => setItem((prev) => prev ? { ...prev, ...updates } : prev)}
          />
        )}
      </main>

      {/* Save button */}
      <div className="fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-md border-t border-border p-4">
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
