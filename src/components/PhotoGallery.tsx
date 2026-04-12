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
import { db, addPhoto, deletePhoto } from '@/lib/db'
import type { Photo } from '@/lib/types'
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
import { ImagePlus, X, GripVertical, Star } from 'lucide-react'
import { updateItem } from '@/lib/db'

interface SortablePhotoProps {
  photo: Photo
  isCover: boolean
  onDelete: (id: string) => void
  onPreview: (id: string) => void
  isOnlyPhoto: boolean
}

function SortablePhoto({ photo, isCover, onDelete, onPreview, isOnlyPhoto }: SortablePhotoProps) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: photo.id })

  useEffect(() => {
    const url = URL.createObjectURL(photo.thumbnailBlob)
    setThumbUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [photo.thumbnailBlob])

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div ref={setNodeRef} style={style} className="relative aspect-square rounded-xl overflow-hidden bg-muted group">
      {/* Image */}
      {thumbUrl && (
        <img
          src={thumbUrl}
          alt="Foto"
          className="w-full h-full object-cover cursor-pointer"
          onClick={() => onPreview(photo.id)}
        />
      )}

      {/* Drag handle */}
      <div
        {...attributes}
        {...listeners}
        className="absolute top-1 left-1 p-1 bg-black/40 rounded text-white cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <GripVertical className="w-3.5 h-3.5" />
      </div>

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
              <AlertDialogAction onClick={() => onDelete(photo.id)}>Löschen</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <button
          onClick={() => onDelete(photo.id)}
          className="absolute top-1 right-1 bg-black/60 rounded-full p-0.5 text-white opacity-0 group-hover:opacity-100 transition-opacity"
          aria-label="Foto löschen"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}

interface PhotoGalleryProps {
  itemId: string
  photoIds: string[]
  onPhotoIdsChange: (ids: string[]) => void
}

export function PhotoGallery({ itemId, photoIds, onPhotoIdsChange }: PhotoGalleryProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [uploading, setUploading] = useState(false)
  const [previewPhotoId, setPreviewPhotoId] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  // Load photos in order based on photoIds
  useEffect(() => {
    if (photoIds.length === 0) { setPhotos([]); return }
    Promise.all(photoIds.map((id) => db.photos.get(id))).then((results) => {
      setPhotos(results.filter(Boolean) as Photo[])
    })
  }, [photoIds])

  // Preview blob URL
  useEffect(() => {
    if (!previewPhotoId) { setPreviewUrl(null); return }
    db.photos.get(previewPhotoId).then((photo) => {
      if (photo) {
        const url = URL.createObjectURL(photo.blob)
        setPreviewUrl(url)
        return () => URL.revokeObjectURL(url)
      }
    })
  }, [previewPhotoId])

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = photoIds.indexOf(active.id as string)
    const newIndex = photoIds.indexOf(over.id as string)
    const newIds = arrayMove(photoIds, oldIndex, newIndex)
    onPhotoIdsChange(newIds)
    await updateItem(itemId, { photoIds: newIds })
  }

  const handleAddPhotos = async (files: FileList | null) => {
    if (!files || uploading) return
    const remaining = 10 - photoIds.length
    if (remaining <= 0) { toast.warning('Maximal 10 Fotos erlaubt'); return }

    setUploading(true)
    try {
      const newIds: string[] = []
      for (const file of Array.from(files).slice(0, remaining)) {
        // Normalize HEIC/HEIF → JPEG before compression
        const normalized = await normalizeImage(file)
        const fullBlob = await imageCompression(normalized, {
          maxSizeMB: 5, maxWidthOrHeight: 1920, useWebWorker: true, fileType: 'image/jpeg', initialQuality: 0.85,
        })
        const thumbBlob = await imageCompression(normalized, {
          maxSizeMB: 0.05, maxWidthOrHeight: 200, useWebWorker: true, fileType: 'image/jpeg',
        })
        const hash = await computeHash(await normalized.arrayBuffer())

        // Duplicate detection
        const existing = await db.photos.where('hash').equals(hash).and((p) => p.itemId === itemId).first()
        if (existing) { toast.info('Dieses Foto wurde bereits hinzugefügt'); continue }

        const photo = await addPhoto(itemId, fullBlob, thumbBlob, hash)
        newIds.push(photo.id)
      }
      if (newIds.length > 0) {
        const updatedIds = [...photoIds, ...newIds]
        onPhotoIdsChange(updatedIds)
        await updateItem(itemId, { photoIds: updatedIds })
      }
    } catch {
      toast.error('Fehler beim Hochladen der Fotos')
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (photoId: string) => {
    await deletePhoto(photoId)
    const newIds = photoIds.filter((id) => id !== photoId)
    onPhotoIdsChange(newIds)
    await updateItem(itemId, { photoIds: newIds })
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Fotos ({photos.length}/10)</h3>
        {photos.length < 10 && (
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

      {photos.length === 0 ? (
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-full aspect-video rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-2 text-muted-foreground hover:border-primary hover:text-primary transition-colors"
        >
          <ImagePlus className="w-8 h-8" />
          <span className="text-sm">Fotos hinzufügen</span>
        </button>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={photos.map((p) => p.id)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photos.map((photo, idx) => (
                <SortablePhoto
                  key={photo.id}
                  photo={photo}
                  isCover={idx === 0}
                  onDelete={handleDelete}
                  onPreview={setPreviewPhotoId}
                  isOnlyPhoto={photos.length === 1}
                />
              ))}
              {photos.length < 10 && (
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
      <Dialog open={!!previewPhotoId} onOpenChange={(open) => { if (!open) setPreviewPhotoId(null) }}>
        <DialogContent className="max-w-screen-sm p-0 overflow-hidden bg-black">
          {previewUrl && (
            <img src={previewUrl} alt="Vorschau" className="w-full h-auto max-h-[90vh] object-contain" />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

async function computeHash(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
