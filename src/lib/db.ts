'use client'

import Dexie, { type Table } from 'dexie'
import type { Item, Photo } from './types'

class SnapSellDB extends Dexie {
  items!: Table<Item, string>
  photos!: Table<Photo, string>

  constructor() {
    super('snapsell')
    this.version(1).stores({
      items: 'id, status, created_at, updated_at',
      photos: 'id, itemId, hash',
    })
  }
}

export const db = new SnapSellDB()

// ─── Item helpers ───────────────────────────────────────────────────────────

export async function createItem(data: Omit<Item, 'id' | 'created_at' | 'updated_at'>): Promise<Item> {
  const now = Date.now()
  const item: Item = {
    ...data,
    id: crypto.randomUUID(),
    created_at: now,
    updated_at: now,
  }
  await db.items.add(item)
  return item
}

export async function updateItem(id: string, data: Partial<Omit<Item, 'id' | 'created_at'>>): Promise<void> {
  await db.items.update(id, { ...data, updated_at: Date.now() })
}

export async function deleteItem(id: string): Promise<void> {
  // Delete all photos belonging to this item first
  await db.photos.where('itemId').equals(id).delete()
  await db.items.delete(id)
}

export async function getItem(id: string): Promise<Item | undefined> {
  return db.items.get(id)
}

// ─── Photo helpers ───────────────────────────────────────────────────────────

export async function addPhoto(
  itemId: string,
  blob: Blob,
  thumbnailBlob: Blob,
  hash: string,
): Promise<Photo> {
  const photo: Photo = {
    id: crypto.randomUUID(),
    itemId,
    blob,
    thumbnailBlob,
    hash,
    created_at: Date.now(),
  }
  await db.photos.add(photo)
  return photo
}

export async function deletePhoto(photoId: string): Promise<void> {
  await db.photos.delete(photoId)
}

export async function getPhoto(photoId: string): Promise<Photo | undefined> {
  return db.photos.get(photoId)
}

export async function getPhotosForItem(itemId: string): Promise<Photo[]> {
  return db.photos.where('itemId').equals(itemId).toArray()
}
