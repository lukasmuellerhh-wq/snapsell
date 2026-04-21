import { v4 as uuidv4 } from 'uuid'
import { VintedJob, JobStatus, CreateVintedJobRequest } from './types'
import { runVintedPublishBot } from './bot/createVintedListing'

// ─── In-memory store ──────────────────────────────────────────────────────────

const vintedJobs = new Map<string, VintedJob>()

// Purge jobs older than 1 hour
const JOB_TTL_MS = 60 * 60 * 1000
setInterval(() => {
  const cutoff = Date.now() - JOB_TTL_MS
  for (const [id, job] of vintedJobs) {
    if (job.createdAt.getTime() < cutoff) {
      vintedJobs.delete(id)
    }
  }
}, 10 * 60 * 1000)

// ─── Concurrency control ──────────────────────────────────────────────────────

const MAX_CONCURRENT = parseInt(process.env.MAX_CONCURRENT_JOBS ?? '2', 10)
let runningCount = 0

// ─── Public API ───────────────────────────────────────────────────────────────

export function createVintedJob(req: CreateVintedJobRequest): string {
  const jobId = uuidv4()
  const now = new Date()

  const job: VintedJob = {
    jobId,
    status: 'queued',
    itemData: req.item,
    credentials: req.credentials,
    shippingMethod: req.shippingMethod ?? 'hermes',
    result: {},
    createdAt: now,
    updatedAt: now,
  }

  vintedJobs.set(jobId, job)
  scheduleVintedJob(jobId)
  return jobId
}

export function getVintedJob(jobId: string): VintedJob | undefined {
  return vintedJobs.get(jobId)
}

// ─── Internal ─────────────────────────────────────────────────────────────────

function scheduleVintedJob(jobId: string): void {
  if (runningCount >= MAX_CONCURRENT) {
    setTimeout(() => scheduleVintedJob(jobId), 500)
    return
  }

  const job = vintedJobs.get(jobId)
  if (!job || job.status !== 'queued') return

  runningCount++
  job.status = 'running'
  job.updatedAt = new Date()

  runVintedPublishBot(job.itemData, job.credentials, job.shippingMethod, jobId)
    .then((result) => {
      updateVintedJob(jobId, 'done', {
        listingUrl: result.listingUrl,
        screenshotPaths: result.screenshotPaths,
      })
    })
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err)
      console.error(`[vinted-queue] job ${jobId} failed:`, msg)
      updateVintedJob(jobId, 'failed', { error: msg })
    })
    .finally(() => {
      runningCount--
    })
}

function updateVintedJob(
  jobId: string,
  status: JobStatus,
  result: { listingUrl?: string; error?: string; screenshotPaths?: string[] },
): void {
  const job = vintedJobs.get(jobId)
  if (!job) return
  job.status = status
  job.result = result
  job.updatedAt = new Date()
  // Scrub credentials once the job is terminal
  job.credentials = { email: '', password: '' }
}
