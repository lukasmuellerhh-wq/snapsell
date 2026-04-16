# SnapSell

AI-powered second-hand selling app. Take a photo, let AI write the listing, publish to Kleinanzeigen — in under 2 minutes.

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (includes Docker Compose)
- [Node.js](https://nodejs.org/) 20+ and npm
- An [Anthropic API key](https://console.anthropic.com/) (for AI item analysis and price suggestions)

---

## Quick Start

### 1. Clone and install dependencies

```bash
git clone <repo-url> snapsell
cd snapsell
npm install
```

### 2. Configure environment variables

Copy the example env file and fill in your values:

```bash
cp .env.local.example .env.local
```

Open `.env.local` and set:

```env
# Required — get yours at console.anthropic.com
ANTHROPIC_API_KEY=sk-ant-...

# Required — used to sign auth sessions (any long random string)
NEXTAUTH_SECRET=your-random-secret-here
NEXTAUTH_URL=http://localhost:3000

# Pre-filled for local dev — no changes needed
DATABASE_URL=postgresql://snapsell:snapsell_dev@localhost:5432/snapsell
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin_dev
MINIO_BUCKET=snapsell-photos
KA_AUTOMATION_URL=http://localhost:4000
```

### 3. Start the backend services

```bash
docker compose up -d
```

This starts:
- **PostgreSQL** on port 5432 — database (migrations run automatically on first start)
- **MinIO** on port 9000 — photo storage (S3-compatible)
- **Redis** on port 6379 — job queue
- **ka-automation** on port 4000 — Playwright bot for Kleinanzeigen publishing

Wait ~15 seconds for all services to be healthy, then verify:

```bash
docker compose ps
```

All services should show `healthy` or `running`.

### 4. Start the Next.js app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Usage

1. **Sign up** — create an account on the login page
2. **Add an item** — tap "New Item" and upload 1–3 photos
3. **Analyze** — click "Analyze with AI" to generate title, description, condition, and category
4. **Price suggestion** — click "Suggest Price" to search live Kleinanzeigen listings for comparable prices
5. **Publish** — go to the Publish tab, enter your Kleinanzeigen credentials once (stored encrypted), and click "Publish to Kleinanzeigen"

---

## Services Overview

| Service | Port | Purpose |
|---------|------|---------|
| Next.js app | 3000 | Frontend + API routes |
| PostgreSQL | 5432 | Database |
| MinIO | 9000 | Photo storage |
| MinIO Console | 9001 | Storage admin UI |
| Redis | 6379 | Job queue |
| ka-automation | 4000 | Kleinanzeigen browser bot |

### MinIO Console

To browse stored photos, open [http://localhost:9001](http://localhost:9001) and log in with:
- Username: `minioadmin`
- Password: `minioadmin_dev`

---

## Kleinanzeigen Publishing

The `ka-automation` service uses Playwright to automate listing creation on Kleinanzeigen.de.

By default it runs in **dry-run mode** (saves as draft, never publishes live). To publish for real, set `KA_DRY_RUN=false` in `docker-compose.yml` and rebuild:

```bash
docker compose up -d --build ka-automation
```

Your Kleinanzeigen credentials are entered once in the app's Settings page and stored encrypted in the database.

---

## Common Commands

```bash
# Start all backend services
docker compose up -d

# Stop all services
docker compose down

# View logs
docker compose logs -f
docker compose logs -f ka-automation   # single service

# Restart a single service after code changes
docker compose up -d --build ka-automation

# Connect to the database
docker compose exec postgres psql -U snapsell

# Run the Next.js dev server
npm run dev

# Run unit tests
npm test

# Run E2E tests (requires dev server running)
npm run test:e2e
```

---

## Resetting the Database

To wipe all data and re-run migrations from scratch:

```bash
docker compose down -v          # removes volumes
docker compose up -d            # starts fresh — migrations run automatically
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router), TypeScript |
| Styling | Tailwind CSS + shadcn/ui |
| Database | PostgreSQL 16 (Docker) |
| File Storage | MinIO (Docker, S3-compatible) |
| Auth | NextAuth.js (credentials) |
| AI | Claude API (Anthropic) |
| Publishing Bot | Playwright (ka-automation container) |
| Job Queue | Redis |
