export type ItemCondition = 'new' | 'like-new' | 'good' | 'fair' | 'poor'
export type ItemStatus = 'draft' | 'published' | 'sold'

export interface Item {
  id: string
  title: string
  description: string
  category: string
  condition: ItemCondition
  tags: string[]
  price: number | null
  currency: string
  status: ItemStatus
  photoIds: string[]
  publishedUrl: string | null
  created_at: number
  updated_at: number
}

export interface Photo {
  id: string
  itemId: string
  blob: Blob
  thumbnailBlob: Blob
  hash: string
  created_at: number
}

export interface AppSettings {
  postcode: string
  city: string
  kaEmail: string
  kaPassword: string // stored encrypted via Web Crypto
}

export type NewItem = Omit<Item, 'id' | 'created_at' | 'updated_at'>

export const CATEGORIES = [
  'Elektronik',
  'Kleidung & Accessoires',
  'Möbel & Wohnen',
  'Bücher & Medien',
  'Sport & Freizeit',
  'Spielzeug & Kinderbedarf',
  'Haushalt & Küche',
  'Fahrzeuge & Zubehör',
  'Garten & Heimwerk',
  'Sonstiges',
] as const

export const CONDITIONS: { value: ItemCondition; label: string }[] = [
  { value: 'new', label: 'Neu' },
  { value: 'like-new', label: 'Wie neu' },
  { value: 'good', label: 'Gut' },
  { value: 'fair', label: 'In Ordnung' },
  { value: 'poor', label: 'Stark gebraucht' },
]

export const STATUS_LABELS: Record<ItemStatus, string> = {
  draft: 'Entwurf',
  published: 'Veröffentlicht',
  sold: 'Verkauft',
}
