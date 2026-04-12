'use client'

/**
 * Converts any image file to JPEG using a canvas element.
 * Works natively on iOS Safari for HEIC/HEIF files.
 * Used before sending images to browser-image-compression or the API.
 */
export async function convertToJpeg(file: File, quality = 0.92): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)

    img.onload = () => {
      URL.revokeObjectURL(url)
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('Canvas context unavailable'))
        return
      }
      ctx.drawImage(img, 0, 0)
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('canvas.toBlob returned null'))
            return
          }
          const baseName = file.name.replace(/\.(heic|heif|HEIC|HEIF)$/, '')
          resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }))
        },
        'image/jpeg',
        quality,
      )
    }

    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(`Failed to load image: ${file.name}`))
    }

    img.src = url
  })
}

/** Returns true if the file is HEIC/HEIF by type or file extension */
export function isHeic(file: File): boolean {
  return (
    file.type === 'image/heic' ||
    file.type === 'image/heif' ||
    /\.(heic|heif)$/i.test(file.name)
  )
}

/**
 * Ensures a file is in a format supported by both browser-image-compression
 * and the Claude API. Converts HEIC/HEIF to JPEG; passes other formats through.
 */
export async function normalizeImage(file: File): Promise<File> {
  if (isHeic(file)) {
    return convertToJpeg(file)
  }
  return file
}
