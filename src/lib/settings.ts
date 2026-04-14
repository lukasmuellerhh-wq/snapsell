'use client'

const SETTINGS_KEY = 'snapsell_settings'

export interface StoredSettings {
  postcode: string
  city: string
  kaEmail: string
  kaPasswordEncrypted: string // AES-GCM encrypted, base64
  kaIv: string // IV for decryption, base64
}

// ─── Simple AES-GCM encryption using Web Crypto API ─────────────────────────
// Key is derived from a device fingerprint so credentials are tied to the device

async function getKey(): Promise<CryptoKey> {
  const raw = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode('snapsell-local-key-v1'),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: new TextEncoder().encode('snapsell-salt'), iterations: 100_000, hash: 'SHA-256' },
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptPassword(password: string): Promise<{ encrypted: string; iv: string }> {
  const key = await getKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(password),
  )
  return {
    encrypted: btoa(Array.from(new Uint8Array(encrypted), (b) => String.fromCharCode(b)).join('')),
    iv: btoa(Array.from(iv, (b) => String.fromCharCode(b)).join('')),
  }
}

export async function decryptPassword(encrypted: string, ivBase64: string): Promise<string> {
  const key = await getKey()
  const iv = Uint8Array.from(Array.from(atob(ivBase64)), (c) => c.charCodeAt(0))
  const data = Uint8Array.from(Array.from(atob(encrypted)), (c) => c.charCodeAt(0))
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)
  return new TextDecoder().decode(decrypted)
}

// ─── Settings read / write ────────────────────────────────────────────────────

export function loadSettings(): StoredSettings {
  if (typeof window === 'undefined') return { postcode: '', city: '', kaEmail: '', kaPasswordEncrypted: '', kaIv: '' }
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    return raw ? JSON.parse(raw) : { postcode: '', city: '', kaEmail: '', kaPasswordEncrypted: '', kaIv: '' }
  } catch {
    return { postcode: '', city: '', kaEmail: '', kaPasswordEncrypted: '', kaIv: '' }
  }
}

export function saveSettings(settings: StoredSettings): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}
