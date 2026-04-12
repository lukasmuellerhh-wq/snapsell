'use client'

import { useState, useRef, useEffect } from 'react'
import imageCompression from 'browser-image-compression'
import { normalizeImage } from '@/lib/imageUtils'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Button } from '@/components/ui/button'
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
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { ImagePlus, X, GripVertical, Star, ChevronLeft, ChevronRight } from 'lucide-react'

interface SortablePhotoProps {
  photoId: string
  url: string
  isCover: boolean
  onDelete: (id: string) => void
  onPreview: (url: string) => void
  isOnlyPhoto: boolean
  isMobile: boolean
  isFirst: boolean
  isLast: boolean
  onMoveLeft: (id: string) => void
  onMoveRight: (id: string) => void
}

function SortablePhoto({
  photoId, url, isCover, onDelete, onPreview, isOnlyPhoto,
  isMobile, isFirst, isLast, onMoveLeft, onMoveRight,
}: SortablePhotoProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: photoId })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div ref={setNodeRef} style={style} className="relative aspect-square rounded-xl overflow-hidden bg-muted group">
      <img
        src={url}
        alt="Foto"
        className="w-full h-full object-cover cursor-pointer"
        onClick={() => onPreview(url)}
      />

      {/* Desktop: drag handle */}
      {!isMobile && (
        <div
          {...attributes}
          {...listeners}
          className="absolute top-1 left-1 p-1 bg-black/40 rounded text-white cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </div>
      )}

      {/* Mobile: left/right reorder buttons */}
      {isMobile && !isFirst && (
        <button
          onClick={(e) => { e.stopPropagation(); onMoveLeft(photoId) }}
          className="absolute top-1/2 left-1 -translate-y-1/2 bg-black/60 rounded-full p-0.5 text-white"
          aria-label="Nach links verschieben"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}
      {isMobile && !isLast && (
        <button
          onClick={(e) => { e.stopPropagation(); onMoveRight(photoId) }}
          className="absolute top-1/2 right-1 -translate-y-1/2 bg-black/60 rounded-full p-0.5 text-white"
          aria-label="Nach rechts verschieben"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      {/* Cover badge */}
      {isCover && (
        <div className="absolute bottom-1 left-1 bg-primary text-primary-foreground text-[10px] font-semibold px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
          <Star className="w-2.5 h-2.5" /> Titelbild
        </div>
      )}

      {/* Delete button */}
      {isOnlyPhoto ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button
              className="absolute top-1 right-1 bg-black/60 rounded-full p-0.5 text-white opacity-0 group-hover:opacity-100 transition-opacity"
              aria-label="Foto löschen"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Letztes Foto löschen?</AlertDialogTitle>
              <AlertDialogDescription>Der Artikel hat dann kein Foto mehr.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Abbrechen</AlertDialogCancel>
              <AlertDialogAction onClick={() => onDelete(photoId)}>Löschen</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <button
          onClick={() => onDelete(photoId)}
          className={`absolute bg-black/60 rounded-full p-0.5 text-white transition-opacity ${
            isMobile
              ? 'top-1 right-1 opacity-100'
              : 'top-1 right-1 opacity-0 group-hover:opacity-100'
          }`}
          aria-label="Foto löschen"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}

export interface PhotoGalleryProps {
  itemId: string
  photoKeys: string[]
  photoUrls: string[]
  onPhotoKeysChange: (keys: string[], urls: string[]) => void
}

export function PhotoGallery({ itemId, photoKeys, photoUrls, onPhotoKeysChange }: PhotoGalleryProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    setIsMobile(mq.matches)
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = photoKeys.indexOf(active.id as string)
    const newIndex = photoKeys.indexOf(over.id as string)
    const newKeys = arrayMove(photoKeys, oldIndex, newIndex)
    const newUrls = arrayMove(photoUrls, oldIndex, newIndex)
    onPhotoKeysChange(newKeys, newUrls)

    await fetch(`/api/items/${itemId}/photos/order`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photoKeys: newKeys }),
    }).catch(() => toast.error('Fehler beim Speichern der Reihenfolge'))
  }

  const handleAddPhotos = async (files: FileList | null) => {
    if (!files || uploading) return
    const remaining = 10 - photoKeys.length
    if (remaining <= 0) { toast.warning('Maximal 10 Fotos erlaubt'); return }

    setUploading(true)
    try {
      const newKeys: string[] = []
      const newUrls: string[] = []

      for (const file of Array.from(files).slice(0, remaining)) {
        const normalized = await normalizeImage(file)
        const compressed = await imageCompression(normalized, {
          maxSizeMB: 5,
          maxWidthOrHeight: 1920,
          useWebWorker: true,
          fileType: 'image/jpeg',
          initialQuality: 0.85,
        })

        const formData = new FormData()
        formData.append('file', compressed, 'photo.jpg')

        const res = await fetch(`/api/items/${itemId}/photos`, {
          method: 'POST',
          body: formData,
        })

        if (res.status === 422) { toast.warning('Maximal 10 Fotos erlaubt'); break }
        if (!res.ok) { toast.error('Fehler beim Hochladen'); continue }

        const data: { id: string; url: string } = await res.json()
        newKeys.push(data.id)
        newUrls.push(data.url)
      }

      if (newKeys.length > 0) {
        onPhotoKeysChange([...photoKeys, ...newKeys], [...photoUrls, ...newUrls])
      }
    } catch {
      toast.error('Fehler beim Hochladen der Fotos')
    } finally {
      setUploading(false)
    }
  }

  const handleMove = async (photoId: string, direction: -1 | 1) => {
    const idx = photoKeys.indexOf(photoId)
    const newIdx = idx + direction
    if (newIdx < 0 || newIdx >= photoKeys.length) return
    const newKeys = arrayMove(photoKeys, idx, newIdx)
    const newUrls = arrayMove(photoUrls, idx, newIdx)
    onPhotoKeysChange(newKeys, newUrls)
    await fetch(`/api/items/${itemId}/photos/order`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photoKeys: newKeys }),
    }).catch(() => toast.error('Fehler beim Speichern der Reihenfolge'))
  }

  const handleDelete = async (photoId: string) => {
    const res = await fetch(`/api/items/${itemId}/photos/${photoId}`, { method: 'DELETE' })
    if (!res.ok) { toast.error('Fehler beim Löschen'); return }
    const idx = photoKeys.indexOf(photoId)
    const newKeys = photoKeys.filter((k) => k !== photoId)
    const newUrls = photoUrls.filter((_, i) => i !== idx)
    onPhotoKeysChange(newKeys, newUrls)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Fotos ({photoKeys.length}/10)</h3>
        {photoKeys.length < 10 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            <ImagePlus className="w-4 h-4 mr-1.5" />
            {uploading ? 'Lädt…' : 'Foto hinzufügen'}
          </Button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple
        capture="environment"
        className="hidden"
        onChange={(e) => handleAddPhotos(e.target.files)}
      />

      {photoKeys.length === 0 ? (
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-full aspect-video rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-2 text-muted-foreground hover:border-primary hover:text-primary transition-colors"
        >
          <ImagePlus className="w-8 h-8" />
          <span className="text-sm">Fotos hinzufügen</span>
        </button>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={photoKeys} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photoKeys.map((photoId, idx) => (
                <SortablePhoto
                  key={photoId}
                  photoId={photoId}
                  url={photoUrls[idx] ?? ''}
                  isCover={idx === 0}
                  onDelete={handleDelete}
                  onPreview={setPreviewUrl}
                  isOnlyPhoto={photoKeys.length === 1}
                  isMobile={isMobile}
                  isFirst={idx === 0}
                  isLast={idx === photoKeys.length - 1}
                  onMoveLeft={(id) => handleMove(id, -1)}
                  onMoveRight={(id) => handleMove(id, 1)}
                />
              ))}
              {photoKeys.length < 10 && (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-square rounded-xl border-2 border-dashed border-border flex items-center justify-center text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                >
                  <ImagePlus className="w-5 h-5" />
                </button>
              )}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {/* Full-screen preview dialog */}
      <Dialog open={!!previewUrl} onOpenChange={(open) => { if (!open) setPreviewUrl(null) }}>
        <DialogContent className="max-w-screen-sm p-0 overflow-hidden bg-black">
          {previewUrl && (
            <img src={previewUrl} alt="Vorschau" className="w-full h-auto max-h-[90vh] object-contain" />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
