'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { db } from '@/lib/db'
import { type Item, STATUS_LABELS, type ItemStatus } from '@/lib/types'
import { ImageIcon } from 'lucide-react'

const STATUS_COLORS: Record<ItemStatus, string> = {
  draft: 'bg-muted text-muted-foreground',
  published: 'bg-emerald-100 text-emerald-700',
  sold: 'bg-slate-100 text-slate-500 line-through',
}

interface ItemCardProps {
  item: Item
}

export function ItemCard({ item }: ItemCardProps) {
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null)

  useEffect(() => {
    if (item.photoIds.length === 0) return
    let objectUrl: string | null = null

    db.photos.get(item.photoIds[0]).then((photo) => {
      if (photo) {
        objectUrl = URL.createObjectURL(photo.thumbnailBlob)
        setThumbnailUrl(objectUrl)
      }
    })

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [item.photoIds])

  const priceLabel =
    item.price === null
      ? null
      : item.price === 0
        ? 'Kostenlos'
        : `€\u00A0${item.price.toFixed(2)}`

  return (
    <Link href={`/items/${item.id}`}>
      <Card className="overflow-hidden hover:shadow-md transition-shadow cursor-pointer group">
        {/* Thumbnail */}
        <div className="aspect-square bg-muted relative overflow-hidden">
          {thumbnailUrl ? (
            <img
              src={thumbnailUrl}
              alt={item.title || 'Artikel'}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-muted-foreground">
              <ImageIcon className="w-10 h-10" />
            </div>
          )}
          {/* Status badge overlay */}
          <div className="absolute top-2 left-2">
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[item.status]}`}>
              {STATUS_LABELS[item.status]}
            </span>
          </div>
        </div>

        {/* Info */}
        <div className="p-3">
          <p className="text-sm font-medium leading-tight line-clamp-2 text-foreground">
            {item.title || <span className="text-muted-foreground italic">Kein Titel</span>}
          </p>
          {priceLabel && (
            <p className="mt-1 text-base font-semibold text-primary">{priceLabel}</p>
          )}
          {item.category && (
            <p className="mt-1 text-xs text-muted-foreground truncate">{item.category}</p>
          )}
        </div>
      </Card>
    </Link>
  )
}
