import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand, CreateBucketCommand, HeadBucketCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

const BUCKET = process.env.MINIO_BUCKET ?? 'photos'

export const s3 = new S3Client({
  region: 'us-east-1', // MinIO ignores region but the SDK requires it
  endpoint: process.env.MINIO_ENDPOINT,
  credentials: {
    accessKeyId: process.env.MINIO_ACCESS_KEY!,
    secretAccessKey: process.env.MINIO_SECRET_KEY!,
  },
  forcePathStyle: true, // Required for MinIO
})

// Ensure the bucket exists on startup — safe to call multiple times
let bucketReady = false
export async function ensureBucket() {
  if (bucketReady) return
  try {
    await s3.send(new HeadBucketCommand({ Bucket: BUCKET }))
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: BUCKET }))
  }
  bucketReady = true
}

/**
 * Upload a photo buffer to MinIO.
 * Returns the object key (used to retrieve the photo later).
 */
export async function uploadPhoto(
  userId: string,
  itemId: string,
  photoId: string,
  buffer: Buffer,
  contentType: string,
): Promise<string> {
  const key = `${userId}/${itemId}/${photoId}.jpg`
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    }),
  )
  return key
}

/**
 * Returns a proxy URL through the Next.js API route /api/photos.
 * This avoids exposing MinIO's localhost endpoint to external clients (e.g. iPhone on the same network).
 */
export async function getPhotoUrl(key: string): Promise<string> {
  return `/api/photos?key=${encodeURIComponent(key)}`
}

/**
 * Generate a pre-signed URL using the Docker-internal MinIO hostname.
 * Use this when the URL will be fetched from inside a Docker container (e.g. ka-automation).
 * The signature is valid only for the internal hostname, not for localhost.
 */
export async function getPhotoUrlInternal(key: string): Promise<string> {
  const internalEndpoint = process.env.MINIO_INTERNAL_URL ?? 'http://minio:9000'
  const internalClient = new S3Client({
    region: 'us-east-1',
    endpoint: internalEndpoint,
    credentials: {
      accessKeyId: process.env.MINIO_ACCESS_KEY!,
      secretAccessKey: process.env.MINIO_SECRET_KEY!,
    },
    forcePathStyle: true,
  })
  return getSignedUrl(
    internalClient,
    new GetObjectCommand({ Bucket: BUCKET, Key: key }),
    { expiresIn: 900 },
  )
}

/**
 * Delete a photo from MinIO.
 */
export async function deletePhoto(key: string): Promise<void> {
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }))
}

/**
 * Construct the MinIO key from its components.
 * photo_keys stores just the photoId UUID; the full key is reconstructed server-side.
 */
export function photoKey(userId: string, itemId: string, photoId: string): string {
  return `${userId}/${itemId}/${photoId}.jpg`
}
