'use client'

import Link from 'next/link'
import { type Item, STATUS_LABELS, type ItemStatus } from '@/lib/types'
import { ImageIcon } from 'lucide-react'

const STATUS_COLORS: Record<ItemStatus, string> = {
  draft: 'bg-black/8 text-foreground/50',
  published: 'bg-emerald-100 text-emerald-700',
  sold: 'bg-slate-100 text-slate-400 line-through',
}

interface ItemCardProps {
  item: Item
}

export function ItemCard({ item }: ItemCardProps) {
  const priceLabel =
    item.price === null
      ? null
      : item.price === 0
        ? 'Kostenlos'
        : `€\u00A0${item.price.toFixed(0)}`

  return (
    <Link href={`/items/${item.id}`}>
      <div className="group rounded-xl overflow-hidden bg-white shadow-[0_2px_8px_-2px_hsl(243_58%_54%/0.10)] hover:shadow-[0_6px_20px_-4px_hsl(243_58%_54%/0.18)] transition-shadow duration-200 cursor-pointer">
        {/* Thumbnail */}
        <div className="aspect-square bg-muted relative overflow-hidden">
          {item.coverUrl ? (
            <img
              src={item.coverUrl}
              alt={item.title || 'Artikel'}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300 ease-out"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-muted-foreground/40">
              <ImageIcon className="w-9 h-9" />
            </div>
          )}
          {/* Status badge overlay */}
          <div className="absolute top-2 left-2">
            <span className={`text-xs font-medium px-2 py-0.5 rounded-md backdrop-blur-sm ${STATUS_COLORS[item.status]}`}>
              {STATUS_LABELS[item.status]}
            </span>
          </div>
        </div>

        {/* Info */}
        <div className="px-3 py-2.5">
          <p className="text-sm font-medium leading-snug line-clamp-2 text-foreground">
            {item.title || <span className="text-muted-foreground italic">Kein Titel</span>}
          </p>
          {priceLabel && (
            <p className="mt-1 text-base font-semibold text-primary tracking-tight">{priceLabel}</p>
          )}
          {item.category && (
            <p className="mt-0.5 text-xs text-muted-foreground truncate">{item.category}</p>
          )}
        </div>
      </div>
    </Link>
  )
}
