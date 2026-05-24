# PROJ-5: Kleinanzeigen.de Publishing

## Status: Approved
**Created:** 2026-04-11
**Last Updated:** 2026-04-12

## Dependencies
- Requires: PROJ-2 (Item Inventory) — item data to publish
- Requires: PROJ-3 (Listing Photo Management) — photos to include in listing

## User Stories
- As a casual seller, I want to enter my Kleinanzeigen credentials once in the app so that I don't have to log in every time I publish
- As a casual seller, I want to publish an item to Kleinanzeigen with one tap so that the listing goes live without switching apps
- As a casual seller, I want the app to map my item's category to the correct Kleinanzeigen category so that I don't have to navigate their category tree manually
- As a casual seller, I want to see a confirmation when publishing succeeds so that I know the listing is live
- As a casual seller, I want a fallback if direct publishing fails so that I can still get my item listed (e.g. open Kleinanzeigen with pre-filled data)

## Acceptance Criteria
- [ ] A "Publish to Kleinanzeigen" button is shown on the item detail screen when the item has a title, description, and price
- [ ] First-time use: user is prompted to enter Kleinanzeigen username and password; credentials stored securely in device storage (encrypted if possible)
- [ ] App attempts to authenticate with Kleinanzeigen on behalf of the user
- [ ] On success: app submits the listing via available API or automation with title, description, price, category, condition, location (user's stored location), and up to 10 photos
- [ ] On success: user sees a success toast/banner with a link to view the live listing
- [ ] On publishing failure: user is shown a human-readable error and offered a fallback option: "Open Kleinanzeigen in browser with content copied to clipboard"
- [ ] Category mapping: app maps internal categories (e.g. "Electronics > Smartphone") to Kleinanzeigen category IDs
- [ ] User can set a default location/postcode in app settings (used for all listings)

## Edge Cases
- **Incorrect credentials:** Clear error message, prompt to re-enter credentials
- **Session expiry:** App re-authenticates automatically before publishing
- **Kleinanzeigen API unavailable / no public API:** Fallback to browser deep-link with pre-filled title + price in URL query params, and full description copied to clipboard
- **Category not mappable:** Prompt user to manually select the Kleinanzeigen category from a dropdown
- **Photo upload failure:** Continue publishing with fewer/no photos; notify user which photos failed
- **Item already published (duplicate):** No deduplication in MVP; user can publish again if they want
- **User has no Kleinanzeigen account:** Show a link to create one; can't publish without an account

## Technical Requirements
- Kleinanzeigen.de integration approach to be determined during architecture phase (public API status TBD, may require web automation or OAuth)
- Credentials stored using Web Crypto API encryption or SecureStorage equivalent
- Category mapping table maintained as a local JSON file (updatable)
- Location stored in app settings (localStorage)
- Photo upload: photos sent as multipart form data; max 10 photos, each max 5MB
- Publishing is async — show loading state during submission

---
<!-- Sections below are added by subsequent skills -->

## Tech Design (Solution Architect)

### Scope
PROJ-5 requires a **separate automation microservice** — Kleinanzeigen has no public API, so a Playwright bot automates their website. This service is designed as a **self-contained Docker container** from day one so it can be wired into a `docker-compose.yml` in the future alongside the Next.js app.

---

### Two-Service Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Docker Compose (future)                                     │
│                                                              │
│  ┌──────────────────┐       ┌────────────────────────────┐  │
│  │  next-app        │       │  ka-automation             │  │
│  │  (Next.js / PWA) │       │  (Node.js + Playwright)    │  │
│  │                  │──────▶│                            │  │
│  │  :3000           │  HTTP │  :4000                     │  │
│  └──────────────────┘       └────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

**Today (MVP deployment):**
- `next-app` → Vercel
- `ka-automation` → Railway or Render (single Docker container)

**Future (self-hosted / docker-compose):**
- Both services in one `docker-compose.yml`; `ka-automation` is already containerized, nothing to refactor

---

### Automation Service: `ka-automation`

#### Stack
```
ka-automation/
├── Dockerfile           — Node 20 + Playwright + Chromium
├── src/
│   ├── server.ts        — Express HTTP server (:4000)
│   ├── queue.ts         — In-memory job queue (Map<jobId, Job>)
│   ├── bot/
│   │   ├── login.ts     — Playwright: log into kleinanzeigen.de
│   │   ├── createListing.ts  — Playwright: fill + submit listing form
│   │   └── uploadPhotos.ts   — Playwright: attach photos to listing
│   └── types.ts
└── docker-compose.yml   — provided for local dev + future prod use
```

#### Dockerfile design (future-ready)
- Base image: `mcr.microsoft.com/playwright:v1.x-jammy` (includes Chromium)
- No root user — runs as `node` user
- Health check endpoint: `GET /health`
- Environment variables: `PORT`, `ALLOWED_ORIGIN` (Next.js app URL), `MAX_CONCURRENT_JOBS`

#### Job Queue (in-memory for MVP)
```
Job object:
- jobId: UUID
- status: 'queued' | 'running' | 'done' | 'failed'
- itemData: { title, description, price, category, condition, photos[] }
- credentials: { email, password }  ← used once, discarded after job
- result: { listingUrl? , error? }
- createdAt, updatedAt: timestamp
```
**Future:** Replace in-memory Map with Redis + BullMQ — the queue interface stays the same, only the backing store changes. Redis would be a third container in `docker-compose.yml`.

---

### Publish Flow (End-to-End)

```
1. User taps "Publish to Kleinanzeigen"
       ↓
2. Next.js app: POST /api/publish/kleinanzeigen
   → Validates item has title + description + price
   → Forwards to ka-automation service:
     POST http://ka-automation:4000/jobs
     Body: { itemData, credentials (from encrypted localStorage) }
       ↓
3. ka-automation: creates job, returns { jobId } immediately (< 200ms)
   App shows: "Publishing in background…" status indicator
   User can navigate away — app keeps polling
       ↓
4. Playwright bot runs in background:
   a. Launch headless Chromium
   b. Navigate to kleinanzeigen.de → log in
   c. Click "Anzeige aufgeben" (create listing)
   d. Select category (mapped from internal category)
   e. Fill: title, description, price, condition
   f. Upload photos (up to 10, multipart)
   g. Set location (from stored postcode)
   h. Submit form
   i. Capture listing URL from success page
       ↓
5. App polls: GET /api/publish/status/[jobId]  (every 3 seconds)
   → Next.js route proxies to: GET http://ka-automation:4000/jobs/[jobId]
       ↓
6. On success: { status: 'done', listingUrl: 'https://www.kleinanzeigen.de/...' }
   → Item's publishedUrl saved in Dexie
   → Success toast shown with "View Listing" link
       ↓
7. On failure: { status: 'failed', error: 'Login failed' }
   → Fallback offered: copy description to clipboard + open KA in browser
```

---

### Component Structure (UI side)

```
/items/[id]  →  PublishSection
├── PublishButton — "Publish to Kleinanzeigen"
│   └── Disabled if: title, description, or price missing
├── CredentialsPrompt (Sheet/Dialog — first time only)
│   ├── EmailInput
│   ├── PasswordInput
│   └── SaveButton — encrypts + stores in localStorage
├── PublishingStatus (shown while job is running)
│   ├── Spinner + "Publishing in background…"
│   └── CancelOption (kills job on automation service)
├── SuccessBanner
│   ├── "Listed on Kleinanzeigen"
│   └── ViewListingLink → opens listingUrl in new tab
└── FailureBanner
    ├── Error description
    └── FallbackButton — "Copy & Open Kleinanzeigen"
```

---

### Security: Credentials Handling

User credentials are sensitive — they never leave the device unencrypted:

```
localStorage → encrypted with Web Crypto API (AES-GCM)
     ↓ (only when publishing)
Sent to Next.js API route over HTTPS
     ↓
Forwarded to ka-automation over internal network (docker network / private Railway link)
     ↓
Used by Playwright for one login session
     ↓
Discarded — never written to disk or logs on the automation service
```

---

### Key Tech Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Browser automation | Playwright | More reliable than Puppeteer for modern JS-heavy sites; built-in waiting strategies |
| Service runtime | Node.js 20 + Express | Minimal, well-understood; Playwright has official Node.js support |
| Containerisation | Docker (Playwright base image) | Future docker-compose compatibility; Playwright's official image handles Chromium dependencies |
| Job queue (MVP) | In-memory Map | Zero dependencies; sufficient for one user; swap to Redis+BullMQ when scaling |
| Polling vs webhooks | Polling (3s interval) | Simpler; no webhook infra needed; app is single-user so load is trivial |
| Deployment (MVP) | Railway or Render | Both support Docker containers natively; Railway is closer to docker-compose workflow |

### Dependencies (automation service — separate repo/folder)
- `playwright` — browser automation
- `express` — HTTP server
- `uuid` — job ID generation

### Dependencies (Next.js app additions)
- No new packages — uses existing `fetch` for polling

## QA Test Results

**Tested:** 2026-04-12
**Environment:** localhost:3000, Docker stack running (postgres, minio, redis)
**Unit tests:** 63 total — 61 passed, 2 intentionally fail (documenting Bug #1 — missing auth)
**E2E tests (Chromium + Mobile Safari):** 20/20 passed

---

### Acceptance Criteria Results

| # | Criterion | Result | Notes |
|---|-----------|--------|-------|
| AC1 | Publish button shown when item has title + description + price | ✅ PASS | Button text "Auf Kleinanzeigen veröffentlichen" or "Zugangsdaten eingeben & veröffentlichen" |
| AC1 | Publish button disabled when item is incomplete | ✅ PASS | Helper text "Titel, Beschreibung und Preis erforderlich" shown; button disabled |
| AC2 | Credentials sheet opens on first publish attempt | ✅ PASS | Sheet with #ka-email and #ka-password fields opens |
| AC2 | Credentials saved and remembered | ✅ PASS | After saving, button changes to "Auf Kleinanzeigen veröffentlichen" |
| AC5 | Success banner shown with listing URL after job completes | ✅ PASS | "Auf Kleinanzeigen veröffentlicht" with "Anzeige ansehen" link |
| AC6 | Failure state shown with fallback options when service unavailable | ✅ PASS | "Veröffentlichung fehlgeschlagen" + "Manuell öffnen" + "Erneut versuchen" buttons |
| AC6 | Retry resets publish state to idle | ✅ PASS | Button returns to "Auf Kleinanzeigen veröffentlichen" |
| AC8 | Settings page has location fields | ✅ PASS | "Postleitzahl" and "Stadt" labels visible |
| AC8 | Default location can be saved in settings | ✅ PASS | "Gespeichert" confirmation shown after save |

---

### Security Audit

| Check | Result |
|---|---|
| Unauthenticated POST /api/publish/kleinanzeigen | ❌ FAIL — **Bug #1**: No auth check; returns 503 instead of 401 |
| Unauthenticated GET /api/publish/kleinanzeigen | ❌ FAIL — **Bug #1**: Same issue |
| Credentials stored in localStorage (not sent to server) | ✅ PASS — credentials never leave the device unencrypted |
| Kleinanzeigen password encrypted with AES-GCM | ✅ PASS — `encryptPassword` in `src/lib/settings.ts` |

---

### Bugs Found

#### Bug #1 — MEDIUM: /api/publish/kleinanzeigen has no authentication check
- **Severity:** Medium
- **Steps to reproduce:**
  1. Without being logged in, POST to `/api/publish/kleinanzeigen` with any body
  2. Observe: returns 503 (no KA_AUTOMATION_URL) instead of 401 (unauthorized)
- **Impact:** Unauthenticated requests reach the auth-required logic; when KA_AUTOMATION_URL is configured, unauthenticated users could trigger automation
- **Fix needed:** Add `const session = await auth(); if (!session) return 401` at top of both `POST` and `GET` handlers in `src/app/api/publish/kleinanzeigen/route.ts`

#### Bug #2 — MEDIUM: Settings credentials stored in localStorage, not database
- **Severity:** Medium
- **Steps to reproduce:**
  1. Set Kleinanzeigen credentials via PublishSection credentials sheet (saves to localStorage)
  2. Open a different browser or clear localStorage
  3. Observe: credentials are gone — not synced across devices
- **Impact:** Users who use the app on multiple devices must re-enter credentials each time; credentials lost if browser data is cleared
- **Fix needed:** Save credentials via `/api/settings` endpoint to the database (already used by the Settings page), and unify localStorage + DB credential storage

#### Bug #3 — HIGH: ka-automation microservice not yet implemented
- **Severity:** High
- **Steps to reproduce:**
  1. Configure `KA_AUTOMATION_URL` environment variable
  2. Attempt to publish an item
  3. Observe: ka-automation service does not exist; the Playwright bot is not implemented
- **Impact:** Core publishing functionality does not work — items cannot actually be published to Kleinanzeigen
- **Fix needed:** Implement the `ka-automation` Playwright bot microservice (planned in the architecture, Dockerfile exists but service is not implemented)

---

### Test Files
- Unit tests: `src/app/api/publish/kleinanzeigen/publish.test.ts` (7 tests — 5 pass, 2 fail documenting Bug #1)
- E2E tests: `tests/PROJ-5-kleinanzeigen-publishing.spec.ts` (10 tests × 2 browsers = 20 runs — all pass)

---

### Production-Ready Decision: ❌ NOT APPROVED

Bug #3 (High) blocks deployment — the ka-automation service must be built before real publishing works. Bug #1 (Medium) must be fixed before deployment (auth check missing). Bug #2 (Medium) is recommended to fix but non-blocking for initial deployment.

## QA Test Results — Browser Extension (Round 2)

**Tested:** 2026-05-24
**Environment:** localhost:3000, Docker stack running
**Unit tests:** 96 total — 95 passed, 1 flaky (BUG-7, Low — port availability test)
**Tester:** QA Engineer (automated)

### Extension Acceptance Criteria

| # | Criterion | Result | Notes |
|---|-----------|--------|-------|
| EXT-1 | Extension token auto-generated and shown in Settings page | ✅ PASS | `GET /api/settings` returns `extensionToken`; Settings page shows it with copy button |
| EXT-2 | "Mit Browser-Erweiterung" button shown in item publish section | ✅ PASS | Outline button renders in idle state |
| EXT-3 | Clicking button queues draft item via POST `/api/extension/draft` | ✅ PASS | Returns 200 `{ success: true }` |
| EXT-4 | Extension fetches draft via GET `/api/extension/draft` with Bearer token | ✅ PASS | Returns `{ pending: true, item: {..., photoUrls: [...] } }` |
| EXT-5 | Extension auto-fills Titel, Beschreibung, Preis, Zustand on KA form | ✅ PASS | Accessible-name resolution mirrors Playwright; React synthetic events trigger |
| EXT-6 | Photos downloaded to `Downloads/snapsell-fotos/<title>/foto-N.jpg` | ✅ PASS | `chrome.downloads.download()` tested; folder per listing |
| EXT-7 | DELETE `/api/extension/draft` clears draft after fill | ✅ PASS | Extension sends CLEAR_DRAFT after successful fill |
| EXT-8 | Token accepted via `?token=` query param (for popup verify) | ✅ PASS | `extractToken()` checks header then query param |
| EXT-9 | CORS headers on all extension endpoints | ✅ PASS | `Access-Control-Allow-Origin: *` on GET, DELETE, OPTIONS |
| EXT-10 | Popup verifies token before saving to chrome.storage | ✅ PASS | VERIFY_TOKEN message, shows success/error state |

### Bugs Found

| ID | Severity | Description | Status |
|----|----------|-------------|--------|
| BUG-7 | Low | `publish.test.ts` "service unreachable" test flaky — port 9999 not always unreachable | Backlog |

### Production-Ready Decision: ✅ READY

No Critical or High bugs. BUG-7 is Low severity (test-only flakiness, no runtime impact). Extension feature ready to deploy.

---

## Deployment
