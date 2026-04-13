import express, { Request, Response, NextFunction } from 'express'
import { createJob, getJob } from './queue'
import { CreateJobRequest } from './types'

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

// ─── Start ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`[ka-automation] listening on port ${PORT}`)
})

export default app
