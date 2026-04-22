export type JobStatus = 'queued' | 'running' | 'done' | 'failed'

export interface ItemData {
  title: string
  description: string
  price: number
  category?: string        // internal category name (e.g. "Elektronik")
  condition?: string       // internal condition key (e.g. "good", "like-new")
  photoUrls?: string[]     // presigned MinIO URLs — bot downloads and uploads
  postcode?: string
  city?: string
  shipping?: 'pickup' | 'shipping' | 'both'  // 'pickup' = Nur Abholung, else = Versand möglich
  priceType?: 'Festpreis' | 'VB' | 'Zu verschenken'  // Kleinanzeigen price type dropdown
}

export interface Credentials {
  email: string
  password: string
}

export interface Job {
  jobId: string
  status: JobStatus
  itemData: ItemData
  credentials: Credentials
  result: {
    listingUrl?: string
    error?: string
    screenshotPaths?: string[]  // debug screenshots saved during the run
  }
  createdAt: Date
  updatedAt: Date
}

export interface CreateJobRequest {
  item: ItemData
  credentials: Credentials
}

