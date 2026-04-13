# AI Coding Starter Kit

> A Next.js template with an AI-powered development workflow using specialized skills for Requirements, Architecture, Frontend, Backend, QA, and Deployment.

## Tech Stack

- **Framework:** Next.js 16 (App Router), TypeScript
- **Styling:** Tailwind CSS + shadcn/ui (copy-paste components)
- **Backend:** Containerised services (Docker / Docker Compose)
- **Database:** PostgreSQL (Docker container)
- **Auth:** Auth.js (NextAuth) or custom JWT service in a container
- **File Storage:** MinIO (Docker container) or local volume
- **Deployment:** Docker Compose (self-hosted) or container platform (Railway, Fly.io)
- **Validation:** Zod + react-hook-form
- **State:** React useState / Context API

## Container Architecture

All backend services run as Docker containers orchestrated with Docker Compose:

```
docker-compose.yml
├── next-app        — Next.js frontend + API routes (port 3000)
├── postgres        — PostgreSQL database (port 5432)
├── minio           — S3-compatible file storage (port 9000)
├── ka-automation   — Playwright bot for Kleinanzeigen publishing (port 4000)
└── redis           — Job queue for background tasks (port 6379, optional)
```

Each service has its own `Dockerfile`. Environment variables are passed via `.env` files — never hardcoded.

## Project Structure

```
src/
  app/              Pages (Next.js App Router)
  components/
    ui/             shadcn/ui components (NEVER recreate these)
  hooks/            Custom React hooks
  lib/              Utilities (db.ts, storage.ts, auth.ts, utils.ts)
ka-automation/      Playwright bot microservice
  Dockerfile
  src/
features/           Feature specifications (PROJ-X-name.md)
  INDEX.md          Feature status overview
docs/
  PRD.md            Product Requirements Document
  production/       Production guides (security, performance)
docker-compose.yml  Local dev + production orchestration
docker-compose.prod.yml  Production overrides
```

## Development Workflow

1. `/requirements` - Create feature spec from idea
2. `/architecture` - Design tech architecture (PM-friendly, no code)
3. `/frontend` - Build UI components (shadcn/ui first!)
4. `/backend` - Build APIs, database schema, container services
5. `/qa` - Test against acceptance criteria + security audit
6. `/deploy` - Build images, deploy via Docker Compose

## Feature Tracking

All features tracked in `features/INDEX.md`. Every skill reads it at start and updates it when done. Feature specs live in `features/PROJ-X-name.md`.

## Bug Backlog

Bugs are tracked in the **Bug Backlog** section of `features/INDEX.md`.

- **To add:** When the user says "add to bug backlog: ..." — ask clarifying questions if severity or reproduction steps are unclear, then add a row with the next BUG-X ID and status **Backlog**. Do NOT fix it. Update the `<!-- Next Available Bug ID -->` comment.
- **To fix:** When the user says "fix bug BUG-X" — update status to **In Progress**, fix it, then mark **Fixed**.
- Severity levels: **Critical** (data loss, security), **High** (core feature broken), **Medium** (workaround exists), **Low** (cosmetic)
- IDs are sequential: BUG-1, BUG-2, etc.

## Improvements Backlog

Small improvements to existing features are tracked in the **Improvements Backlog** section of `features/INDEX.md`.

- **To add:** When the user says "add improvement to backlog: ..." — before recording it, ask a few clarifying questions and propose design choices if the improvement is ambiguous or has meaningful decisions (e.g. where it appears, how it behaves, what the fallback is). Skip questions only if the improvement is completely unambiguous. Once clarified, add a row to the backlog table with the next IMPR-X ID and status **Backlog**. Do NOT implement it. Update the `<!-- Next Available ID -->` comment.
- **To implement:** When the user says "implement improvement IMPR-X" — update its status to **In Progress**, implement it directly with `/frontend` or `/backend` (no requirements/architecture phase needed), then mark it **Done**.
- IDs are sequential: IMPR-1, IMPR-2, etc.

## Key Conventions

- **Feature IDs:** PROJ-1, PROJ-2, etc. (sequential)
- **Commits:** `feat(PROJ-X): description`, `fix(PROJ-X): description`
- **Single Responsibility:** One feature per spec file
- **shadcn/ui first:** NEVER create custom versions of installed shadcn components
- **Human-in-the-loop:** All workflows have user approval checkpoints
- **Tests:** Unit tests co-located next to source files (`useHook.test.ts` next to `useHook.ts`). E2E tests in `tests/`.

## Build & Test Commands

```bash
# Next.js (run inside next-app container or locally)
npm run dev          # Development server (localhost:3000)
npm run build        # Production build
npm run lint         # ESLint
npm run start        # Production server
npm test             # Vitest unit/integration tests
npm run test:e2e     # Playwright E2E tests
npm run test:all     # Both test suites

# Docker Compose
docker compose up              # Start all services (dev)
docker compose up --build      # Rebuild images and start
docker compose down            # Stop all services
docker compose logs -f         # Follow logs for all services
docker compose logs -f next-app  # Follow logs for one service
docker compose exec postgres psql -U postgres  # Connect to DB
```

## Product Context

@docs/PRD.md

## Feature Overview

@features/INDEX.md
