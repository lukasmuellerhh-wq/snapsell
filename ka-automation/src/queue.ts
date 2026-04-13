import { v4 as uuidv4 } from 'uuid'
import { Job, JobStatus, CreateJobRequest } from './types'
import { runPublishBot } from './bot/createListing'
import type { BotResult } from './bot/createListing'

// ─── In-memory store ──────────────────────────────────────────────────────────
// MVP: single Map per process. Replace with Redis+BullMQ when scaling to multiple workers.

const jobs = new Map<string, Job>()

// Purge jobs older than 1 hour to prevent unbounded memory growth
const JOB_TTL_MS = 60 * 60 * 1000
setInterval(() => {
  const cutoff = Date.now() - JOB_TTL_MS
  for (const [id, job] of jobs) {
    if (job.createdAt.getTime() < cutoff) {
      jobs.delete(id)
    }
  }
}, 10 * 60 * 1000) // run every 10 minutes

// ─── Concurrency control ──────────────────────────────────────────────────────
const MAX_CONCURRENT = parseInt(process.env.MAX_CONCURRENT_JOBS ?? '2', 10)
let runningCount = 0

// ─── Queue processing ─────────────────────────────────────────────────────────

/** Create a new job, enqueue it, and return the jobId immediately. */
export function createJob(req: CreateJobRequest): string {
  const jobId = uuidv4()
  const now = new Date()

  const job: Job = {
    jobId,
    status: 'queued',
    itemData: req.item,
    credentials: req.credentials,
    result: {},
    createdAt: now,
    updatedAt: now,
  }

  jobs.set(jobId, job)
  scheduleJob(jobId)
  return jobId
}

export function getJob(jobId: string): Job | undefined {
  return jobs.get(jobId)
}

// ─── Internal ─────────────────────────────────────────────────────────────────

function scheduleJob(jobId: string): void {
  if (runningCount >= MAX_CONCURRENT) {
    // Will be picked up by the next job completion
    setTimeout(() => scheduleJob(jobId), 500)
    return
  }

  const job = jobs.get(jobId)
  if (!job || job.status !== 'queued') return

  runningCount++
  job.status = 'running'
  job.updatedAt = new Date()

  runPublishBot(job.itemData, job.credentials, jobId)
    .then((result: BotResult) => {
      updateJob(jobId, 'done', { listingUrl: result.listingUrl, screenshotPaths: result.screenshotPaths })
    })
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err)
      console.error(`[ka-automation] job ${jobId} failed:`, msg)
      updateJob(jobId, 'failed', { error: msg })
    })
    .finally(() => {
      runningCount--
    })
}

function updateJob(jobId: string, status: JobStatus, result: { listingUrl?: string; error?: string; screenshotPaths?: string[] }): void {
  const job = jobs.get(jobId)
  if (!job) return
  job.status = status
  job.result = result
  job.updatedAt = new Date()
  // Scrub credentials from memory once the job is terminal
  job.credentials = { email: '', password: '' }
}
