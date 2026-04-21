import express, { Request, Response, NextFunction } from 'express'
import * as fs from 'fs'
import * as path from 'path'
import { screenshotDirForJob } from './bot/createListing'
import { createJob, getJob } from './queue'
import { createVintedJob, getVintedJob } from './vintedQueue'
import { CreateJobRequest, CreateVintedJobRequest } from './types'

const app = express()
const PORT = parseInt(process.env.PORT ?? '4000', 10)

// ─── Middleware ───────────────────────────────────────────────────────────────

app.use(express.json({ limit: '1mb' }))

// Optional: restrict to calls from the Next.js app only
app.use((req: Request, res: Response, next: NextFunction): void => {
  const origin = process.env.ALLOWED_ORIGIN
  if (origin && req.headers.origin && req.headers.origin !== origin) {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  next()
})

// ─── Routes ───────────────────────────────────────────────────────────────────

/** Health check */
app.get('/health', (_req: Request, res: Response): void => {
  res.json({ status: 'ok', uptime: process.uptime() })
})

/**
 * POST /jobs
 * Body: { item: ItemData, credentials: Credentials }
 * Returns: { jobId: string }
 */
app.post('/jobs', (req: Request, res: Response): void => {
  const body = req.body as Partial<CreateJobRequest>

  if (!body.item || !body.credentials) {
    res.status(400).json({ error: 'Missing item or credentials in request body' })
    return
  }

  const { item, credentials } = body

  if (!item.title || !item.description || item.price === undefined || item.price === null) {
    res.status(400).json({ error: 'item must have title, description, and price' })
    return
  }

  if (!credentials.email || !credentials.password) {
    res.status(400).json({ error: 'credentials must have email and password' })
    return
  }

  const jobId = createJob({ item, credentials })
  console.log(`[server] job created: ${jobId}`)
  res.status(202).json({ jobId })
})

/**
 * GET /jobs/:jobId
 * Returns: { status, listingUrl?, error? }
 */
app.get('/jobs/:jobId', (req: Request, res: Response): void => {
  const job = getJob(req.params.jobId)

  if (!job) {
    res.status(404).json({ error: 'Job not found' })
    return
  }

  res.json({
    jobId: job.jobId,
    status: job.status,
    listingUrl: job.result.listingUrl ?? null,
    error: job.result.error ?? null,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  })
})

/**
 * GET /jobs/:jobId/screenshot
 * Returns the most recent debug screenshot for a job as a PNG image.
 * Useful for debugging headless browser failures.
 */
app.get('/jobs/:jobId/screenshot', (req: Request, res: Response): void => {
  const { jobId } = req.params

  // Read screenshots directly from disk — available even if job threw before returning
  const dir = screenshotDirForJob(jobId)
  const files = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter(f => f.endsWith('.png')).sort()
    : []

  if (files.length === 0) {
    res.status(404).json({ error: 'No screenshot available', jobId })
    return
  }

  // ?index=N selects a specific screenshot; default is the last one
  const idx = req.query.index !== undefined ? parseInt(req.query.index as string) : files.length - 1
  const file = files[Math.min(idx, files.length - 1)]
  const filePath = path.join(dir, file)

  res.setHeader('Content-Type', 'image/png')
  res.setHeader('X-Screenshot-Name', file)
  res.setHeader('X-Screenshot-Count', String(files.length))
  res.send(fs.readFileSync(filePath))
})

// ─── Vinted Routes ───────────────────────────────────────────────────────────

/**
 * POST /vinted-jobs
 * Body: { item: VintedItemData, credentials: Credentials, shippingMethod?: string }
 * Returns: { jobId: string }
 */
app.post('/vinted-jobs', (req: Request, res: Response): void => {
  const body = req.body as Partial<CreateVintedJobRequest>

  if (!body.item || !body.credentials) {
    res.status(400).json({ error: 'Missing item or credentials in request body' })
    return
  }

  const { item, credentials } = body

  if (!item.title || !item.description || item.price === undefined || item.price === null) {
    res.status(400).json({ error: 'item must have title, description, and price' })
    return
  }

  if (!credentials.email || !credentials.password) {
    res.status(400).json({ error: 'credentials must have email and password' })
    return
  }

  const jobId = createVintedJob({
    item,
    credentials,
    shippingMethod: body.shippingMethod,
  })
  console.log(`[server] vinted job created: ${jobId}`)
  res.status(202).json({ jobId })
})

/**
 * GET /vinted-jobs/:jobId
 * Returns: { status, listingUrl?, error? }
 */
app.get('/vinted-jobs/:jobId', (req: Request, res: Response): void => {
  const job = getVintedJob(req.params.jobId)

  if (!job) {
    res.status(404).json({ error: 'Vinted job not found' })
    return
  }

  res.json({
    jobId: job.jobId,
    status: job.status,
    listingUrl: job.result.listingUrl ?? null,
    error: job.result.error ?? null,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  })
})

// ─── Start ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`[ka-automation] listening on port ${PORT}`)
})

export default app
