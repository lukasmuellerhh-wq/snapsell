export type ItemCondition = 'new' | 'like-new' | 'good' | 'fair' | 'poor'
export type ItemStatus = 'draft' | 'published' | 'sold'
export type PriceType = 'VB' | 'Festpreis' | 'Zu verschenken'
export type ShippingOption = 'shipping' | 'pickup' | 'both'

export interface PriceSource {
  title: string
  url: string
  price: number
}

export interface CachedPriceSuggestion {
  suggestedPrice: number | null
  min: number | null
  max: number | null
  sourceCount: number
  rationale: string
  sources?: PriceSource[]
  cachedAt: string // ISO timestamp
}

export interface Item {
  id: string
  title: string
  description: string
  category: string
  condition: ItemCondition
  tags: string[]
  price: number | null
  priceType: PriceType
  shipping: ShippingOption
  currency: string
  status: ItemStatus
  photoKeys: string[]     // array of photoId UUIDs (MinIO key = userId/itemId/photoId.jpg)
  publishedUrl: string | null
  priceSuggestion: CachedPriceSuggestion | null
  createdAt: string       // ISO timestamp
  updatedAt: string       // ISO timestamp
  // Optional: populated by GET /api/items (list) and GET /api/items/[id]
  photoUrls?: string[]    // pre-signed MinIO URLs, parallel to photoKeys
  coverUrl?: string | null
  // Vinted-specific fields
  brand?: string | null
  size?: string | null
  color?: string | null
  vintedUrl?: string | null
}

export type NewItem = Omit<Item, 'id' | 'createdAt' | 'updatedAt' | 'photoUrls' | 'coverUrl'>

export interface AppSettings {
  postcode: string
  city: string
  kaEmail: string
  kaPassword: string
  vintedEmail?: string
  vintedPassword?: string
  vintedDefaultShipping?: string
}

export const VINTED_FASHION_CATEGORIES: readonly string[] = [
  'Kleidung & Accessoires',
  'Spielzeug & Kinderbedarf',
]

export const VINTED_COLORS = [
  'Schwarz', 'Weiß', 'Grau', 'Beige', 'Braun',
  'Rot', 'Pink', 'Orange', 'Gelb', 'Grün',
  'Blau', 'Marineblau', 'Lila', 'Silber', 'Gold',
  'Mehrfarbig', 'Gemustert',
] as const

export const VINTED_CLOTHING_SIZES = [
  'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL',
  '32', '34', '36', '38', '40', '42', '44', '46', '48', '50', '52',
] as const

export const VINTED_SHOE_SIZES = [
  '35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46', '47',
] as const

export const VINTED_SHIPPING_OPTIONS = [
  { value: 'hermes', label: 'Hermes' },
  { value: 'dhl', label: 'DHL' },
  { value: 'dpd', label: 'DPD' },
  { value: 'gls', label: 'GLS' },
] as const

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
