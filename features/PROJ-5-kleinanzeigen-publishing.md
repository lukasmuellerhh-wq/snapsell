# PROJ-5: Kleinanzeigen.de Publishing

## Status: In Progress
**Created:** 2026-04-11
**Last Updated:** 2026-04-11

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
_To be added by /qa_

## Deployment
_To be added by /deploy_
