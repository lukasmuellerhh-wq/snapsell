'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { ItemCard } from '@/components/ItemCard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Plus, Search, Settings, Camera } from 'lucide-react'
import type { Item } from '@/lib/types'

export default function Home() {
  const [items, setItems] = useState<Item[] | undefined>(undefined)
  const [query, setQuery] = useState('')

  useEffect(() => {
    fetch('/api/items')
      .then((r) => r.json())
      .then((data) => setItems(data.items ?? []))
      .catch(() => setItems([]))
  }, [])

  const filtered = (items ?? []).filter(
    (item) =>
      !query || item.title.toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight">
            Flick
          </h1>
          <Link href="/settings">
            <Button variant="ghost" size="icon" aria-label="Einstellungen">
              <Settings className="w-5 h-5" />
            </Button>
          </Link>
        </div>
      </header>

      {/* Search bar */}
      <div className="max-w-2xl mx-auto w-full px-4 pt-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Artikel suchen…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {/* Content */}
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-4 pb-24">
        {items === undefined ? (
          // Loading skeleton
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="aspect-square rounded-lg bg-muted animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 && query ? (
          // No search results
          <div className="text-center py-16 text-muted-foreground">
            <Search className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">Keine Artikel für „{query}" gefunden</p>
          </div>
        ) : filtered.length === 0 ? (
          // Empty state
          <div className="text-center py-20">
            <div className="w-20 h-20 rounded-2xl bg-accent flex items-center justify-center mx-auto mb-5">
              <Camera className="w-10 h-10 text-primary" />
            </div>
            <h2 className="text-lg font-semibold mb-2">Noch keine Artikel</h2>
            <p className="text-sm text-muted-foreground mb-6 max-w-xs mx-auto">
              Mach ein Foto — die KI schreibt Titel, Beschreibung und Preis.
            </p>
            <Link href="/items/new">
              <Button size="lg" className="rounded-full px-8">
                <Plus className="w-5 h-5 mr-2" />
                Ersten Artikel hinzufügen
              </Button>
            </Link>
          </div>
        ) : (
          // Item grid
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filtered.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </main>

      {/* Floating Add Button (when items exist) */}
      {(filtered.length > 0 || query) && (
        <Link href="/items/new" className="fixed bottom-6 right-6 z-50">
          <Button size="lg" className="rounded-full w-14 h-14 shadow-[0_4px_16px_-2px_hsl(243_58%_54%/0.45)]" aria-label="Artikel hinzufügen">
            <Plus className="w-6 h-6" />
          </Button>
        </Link>
      )}
    </div>
  )
}
