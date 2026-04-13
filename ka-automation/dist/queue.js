"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createJob = createJob;
exports.getJob = getJob;
const uuid_1 = require("uuid");
const createListing_1 = require("./bot/createListing");
// ─── In-memory store ──────────────────────────────────────────────────────────
// MVP: single Map per process. Replace with Redis+BullMQ when scaling to multiple workers.
const jobs = new Map();
// Purge jobs older than 1 hour to prevent unbounded memory growth
const JOB_TTL_MS = 60 * 60 * 1000;
setInterval(() => {
    const cutoff = Date.now() - JOB_TTL_MS;
    for (const [id, job] of jobs) {
        if (job.createdAt.getTime() < cutoff) {
            jobs.delete(id);
        }
    }
}, 10 * 60 * 1000); // run every 10 minutes
// ─── Concurrency control ──────────────────────────────────────────────────────
const MAX_CONCURRENT = parseInt(process.env.MAX_CONCURRENT_JOBS ?? '2', 10);
let runningCount = 0;
// ─── Queue processing ─────────────────────────────────────────────────────────
/** Create a new job, enqueue it, and return the jobId immediately. */
function createJob(req) {
    const jobId = (0, uuid_1.v4)();
    const now = new Date();
    const job = {
        jobId,
        status: 'queued',
        itemData: req.item,
        credentials: req.credentials,
        result: {},
        createdAt: now,
        updatedAt: now,
    };
    jobs.set(jobId, job);
    scheduleJob(jobId);
    return jobId;
}
function getJob(jobId) {
    return jobs.get(jobId);
}
// ─── Internal ─────────────────────────────────────────────────────────────────
function scheduleJob(jobId) {
    if (runningCount >= MAX_CONCURRENT) {
        // Will be picked up by the next job completion
        setTimeout(() => scheduleJob(jobId), 500);
        return;
    }
    const job = jobs.get(jobId);
    if (!job || job.status !== 'queued')
        return;
    runningCount++;
    job.status = 'running';
    job.updatedAt = new Date();
    (0, createListing_1.runPublishBot)(job.itemData, job.credentials)
        .then((listingUrl) => {
        updateJob(jobId, 'done', { listingUrl });
    })
        .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[ka-automation] job ${jobId} failed:`, msg);
        updateJob(jobId, 'failed', { error: msg });
    })
        .finally(() => {
        runningCount--;
    });
}
function updateJob(jobId, status, result) {
    const job = jobs.get(jobId);
    if (!job)
        return;
    job.status = status;
    job.result = result;
    job.updatedAt = new Date();
    // Scrub credentials from memory once the job is terminal
    job.credentials = { email: '', password: '' };
}
