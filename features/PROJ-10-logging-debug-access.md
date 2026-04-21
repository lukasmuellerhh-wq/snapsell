# PROJ-10: Structured Logging & Debug Access

## Status: Architected
**Created:** 2026-04-21
**Last Updated:** 2026-04-21

## Goal
Give Claude reliable access to logs from all services so errors can be diagnosed and reproduced without manual copy-paste from the user. Also capture structured user-action events (what the user did, in what order) so errors can be reproduced programmatically.

## Scope (Phase 1 — Simple)
- Dozzle for centralized Docker log viewing across all containers
- Structured `app_logs` table for semantic user-action events
- `scripts/debug.sh` for Claude to pull logs during a debugging session

## Out of Scope (Phase 2 — Complex)
- Automated fix verification / replay testing
- Log-based alerting or notifications

## Acceptance Criteria
- [ ] Dozzle running as a container, accessible in the browser
- [ ] Dozzle protected with username + password
- [ ] All 5 app containers visible in Dozzle (next-app, ka-automation, postgres, minio, redis)
- [ ] App logs key user actions to `app_logs` table: publish started/done/failed, AI analysis called, item saved/deleted, errors with stack traces
- [ ] `GET /api/logs` returns recent `app_logs` entries, protected by a secret token
- [ ] `scripts/debug.sh` fetches and formats logs from both Dozzle and `/api/logs` for Claude to read
- [ ] `debug.sh <item-id>` filters logs for a specific item

---

## Tech Design (Solution Architect)

### Overview

Two complementary log sources:

```
All Docker containers
+-- stdout/stderr → Dozzle (new container)
                    +-- Browser UI at http://flick:8080
                    +-- REST API for Claude

Next.js app (structured events)
+-- Key API routes → app_logs table (PostgreSQL)
                    +-- /api/logs endpoint (token-protected)

scripts/debug.sh (local, run by Claude)
+-- Queries Dozzle API → raw container logs
+-- Queries /api/logs  → structured user-action events
+-- Outputs formatted, readable summary
```

### Component Structure

No UI changes to the app. Everything is backend + infrastructure.

```
docker-compose.nas.yml
+-- dozzle (new container)
    +-- Mounts Docker socket (read-only)
    +-- Port 8080
    +-- Basic auth (username + password from .env)

PostgreSQL
+-- app_logs table (new)

Next.js API routes (instrumented)
+-- POST /api/publish/kleinanzeigen → log job.queued, job.done, job.failed
+-- POST /api/analyze               → log analyze.called, analyze.done, analyze.failed
+-- PUT  /api/items/[id]            → log item.saved
+-- DELETE /api/items/[id]          → log item.deleted
+-- Any unhandled error             → log error with stack trace

/api/logs (new, token-protected)
+-- GET ?level=error&item_id=X&limit=50
```

### Data Model

**New `app_logs` table:**
```
Each entry has:
- id         — unique ID
- user_id    — who triggered it (nullable)
- item_id    — which item (nullable)
- event      — e.g. "publish.started", "analyze.failed", "item.saved"
- level      — "info", "warn", "error"
- payload    — JSON: job ID, error message, stack trace, duration ms
- created_at — timestamp

Auto-purged: entries older than 30 days deleted on insert
```

### Tech Decisions

| Decision | Choice | Why |
|---|---|---|
| Central log viewer | Dozzle | 1 container, ~20MB RAM, zero config, covers all services |
| Structured events | PostgreSQL table | Already there, queryable by item ID |
| Log API auth | Secret token (`LOG_TOKEN` in .env) | Claude calls from outside the app — no user session |
| Log writes | Fire-and-forget | Must never slow down or break the main request |
| Dozzle auth | Built-in basic auth | Keeps logs private on the LAN |

### New Files

**Infrastructure:**
- `docker-compose.nas.yml` — add `dozzle` service
- `docker/postgres/migrations/005_add_logs.sql` — `app_logs` table

**Backend:**
- `src/app/api/logs/route.ts` — GET endpoint, token-protected
- `src/lib/logger.ts` — `logEvent(event, payload)` helper used across API routes

**Scripts:**
- `scripts/debug.sh` — fetches + formats logs for Claude

### New Environment Variables
- `LOG_TOKEN` — secret token to protect `/api/logs` (add to `.env` and `.env.local.example`)
- `DOZZLE_USERNAME` / `DOZZLE_PASSWORD` — Dozzle basic auth credentials

### `scripts/debug.sh` usage
```
bash scripts/debug.sh              # last 50 errors across all sources
bash scripts/debug.sh <item-id>    # all events for a specific item
bash scripts/debug.sh --container ka-automation  # raw Dozzle logs for one container
```

---

## QA Test Results
_To be added by /qa_

## Deployment
_To be added by /deploy_
