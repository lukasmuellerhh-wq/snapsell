# PROJ-10: Structured Logging & Debug Access

## Status: Approved
**Created:** 2026-04-21
**Last Updated:** 2026-04-21

## Goal
Give Claude reliable access to logs from all services so errors can be diagnosed and reproduced without manual copy-paste from the user. The app writes structured events to stdout; Dozzle collects everything centrally.

## Scope (Phase 1 — Simple)
- Dozzle for centralized Docker log viewing across all containers
- Structured `console.log` events in key API routes (stdout only — no DB)
- `scripts/debug.sh` for Claude to pull and filter logs during a debugging session

## Out of Scope (Phase 2 — Complex)
- Automated fix verification / replay testing
- Log-based alerting or notifications

## Acceptance Criteria
- [ ] Dozzle running as a container, accessible in the browser at http://flick:8080
- [ ] Dozzle protected with username + password
- [ ] All 5 app containers visible in Dozzle (next-app, ka-automation, postgres, minio, redis)
- [ ] App emits structured log lines to stdout for key events: publish started/done/failed, AI analysis called/done/failed, item saved/deleted, unhandled errors with stack traces
- [ ] Log lines include item ID and event name so they can be grepped
- [ ] `scripts/debug.sh` queries Dozzle API and formats output for Claude
- [ ] `debug.sh <item-id>` filters logs for a specific item across all containers
- [ ] `debug.sh --container ka-automation` shows raw logs for one container

---

## Tech Design (Solution Architect)

### Overview

The app follows the [12-factor app](https://12factor.net/logs) logging principle: write to stdout, let infrastructure handle collection. Dozzle is that infrastructure.

```
All Docker containers (stdout/stderr)
+-- next-app        → structured JSON log lines
+-- ka-automation   → Playwright + job queue logs
+-- postgres        → query errors, connection issues
+-- minio           → storage errors
+-- redis           → queue errors
         ↓
      Dozzle (new container)
         +-- Browser UI:  http://flick:8080
         +-- REST API:    http://flick:8080/api/logs/...  ← Claude queries this

scripts/debug.sh (runs locally on dev machine)
+-- Calls Dozzle REST API
+-- Greps for item ID or error level
+-- Prints formatted, readable summary
```

### Component Structure

No database changes. No new API routes in the app.

```
docker-compose.nas.yml
+-- dozzle (new container)
    +-- Mounts /var/run/docker.sock (read-only)
    +-- Port 8080
    +-- Basic auth via DOZZLE_USERNAME / DOZZLE_PASSWORD

Next.js API routes (log calls added — stdout only)
+-- POST /api/publish/kleinanzeigen → console.log publish.started / publish.done / publish.failed
+-- POST /api/analyze               → console.log analyze.called / analyze.done / analyze.failed
+-- PUT  /api/items/[id]            → console.log item.saved
+-- DELETE /api/items/[id]          → console.log item.deleted
+-- Unhandled errors                → console.error with stack trace + item ID

ka-automation
+-- Already logs [bot] prefixed lines — no changes needed
```

### Log Line Format

All structured log lines follow the same pattern so `debug.sh` can parse them:

```
[event] publish.started itemId=abc123 jobId=xyz price=25
[event] publish.failed  itemId=abc123 jobId=xyz error="category not selected"
[event] analyze.done    itemId=abc123 duration=1842ms
[error] unhandled       itemId=abc123 error="..." stack="..."
```

### Tech Decisions

| Decision | Choice | Why |
|---|---|---|
| Log collection | Dozzle | 1 container, ~20MB RAM, zero config, REST API, covers all services |
| Log storage | Stdout only (no DB table) | 12-factor standard — app doesn't know where logs go |
| Structured format | Plain `console.log` with prefixes | No extra packages, parseable by grep and Dozzle |
| Dozzle auth | Built-in basic auth | Keeps logs private on the LAN |
| No `/api/logs` endpoint | Removed | Dozzle's own API replaces it — no coupling to the app |

### New Files

**Infrastructure:**
- `docker-compose.nas.yml` — add `dozzle` service

**App instrumentation:**
- `src/lib/logger.ts` — thin `log(event, payload)` helper that writes formatted lines to stdout

**Scripts:**
- `scripts/debug.sh` — queries Dozzle API, filters and formats for Claude

### New Environment Variables
- `DOZZLE_USERNAME` / `DOZZLE_PASSWORD` — Dozzle basic auth (add to `.env` and `.env.local.example`)

### `scripts/debug.sh` usage
```
bash scripts/debug.sh                        # last 50 error lines across all containers
bash scripts/debug.sh <item-id>              # all [event] lines for a specific item
bash scripts/debug.sh --container ka-automation  # raw logs for one container
```

---

## QA Test Results

**Date:** 2026-04-21
**Result: APPROVED** — 1 Medium bug found and fixed during QA.

### Acceptance Criteria

| # | Criterion | Status |
|---|-----------|--------|
| 1 | Dozzle running as a container, accessible at http://flick:8080 | ✅ Pass |
| 2 | Dozzle protected with username + password | ✅ Pass (after BUG-3 fix) |
| 3 | All 5 app containers visible in Dozzle | ✅ Pass |
| 4 | App emits structured log lines for key events | ✅ Pass |
| 5 | Log lines include item ID and event name | ✅ Pass |
| 6 | `scripts/debug.sh` queries Dozzle API | ✅ Pass |
| 7 | `debug.sh <item-id>` filters logs for a specific item | ✅ Pass |
| 8 | `debug.sh --container ka-automation` shows raw logs | ✅ Pass |

### Unit Tests
- **`src/lib/logger.test.ts`** — 10 tests covering all log levels, field serialization, stack trace separation, empty payload. All pass.
- Full suite: 75/75 tests pass (`npm test`)

### Bugs Found

| ID | Description | Severity | Status |
|----|-------------|----------|--------|
| BUG-3 | Dozzle v8+ (`latest`) drops env var auth — starts unprotected | Medium | Fixed: pinned to `amir20/dozzle:v6` |

### Security Audit
- Dozzle protected on LAN with basic auth (after BUG-3 fix)
- Docker socket mounted read-only (`ro`) — no write access
- No new API routes exposed in the Next.js app
- Log lines contain no secrets — only item IDs, event names, durations

## Deployment

**Deployed:** 2026-04-21
**URL:** http://flick:3000 (app), http://flick:8888 (Dozzle log viewer)

**Notes:**
- Port 8888 used for Dozzle (8080 was already in use on the NAS)
- Dozzle auth uses `users.yml` with bcrypt hash (v8 removed env var auth)
- Auth credentials: username `admin`, password from `.env`
