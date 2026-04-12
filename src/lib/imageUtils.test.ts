import { describe, it, expect } from 'vitest'
import { isHeic } from './imageUtils'

describe('isHeic', () => {
  it('returns true for image/heic MIME type', () => {
    const file = new File([], 'photo.jpg', { type: 'image/heic' })
    expect(isHeic(file)).toBe(true)
  })

  it('returns true for image/heif MIME type', () => {
    const file = new File([], 'photo.jpg', { type: 'image/heif' })
    expect(isHeic(file)).toBe(true)
  })

  it('returns true for .heic file extension', () => {
    const file = new File([], 'IMG_1234.HEIC', { type: '' })
    expect(isHeic(file)).toBe(true)
  })

  it('returns true for .heif file extension', () => {
    const file = new File([], 'photo.heif', { type: '' })
    expect(isHeic(file)).toBe(true)
  })

  it('returns false for standard JPEG', () => {
    const file = new File([], 'photo.jpg', { type: 'image/jpeg' })
    expect(isHeic(file)).toBe(false)
  })

  it('returns false for PNG', () => {
    const file = new File([], 'photo.png', { type: 'image/png' })
    expect(isHeic(file)).toBe(false)
  })

  it('returns false for WebP', () => {
    const file = new File([], 'photo.webp', { type: 'image/webp' })
    expect(isHeic(file)).toBe(false)
  })
})
