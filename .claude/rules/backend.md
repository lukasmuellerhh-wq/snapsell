---
paths:
  - "src/app/api/**"
  - "src/lib/db*"
  - "src/lib/storage*"
  - "src/lib/auth*"
  - "docker-compose*"
  - "**/Dockerfile"
---

# Backend Development Rules

## Database (PostgreSQL in Docker)
- ALWAYS use parameterized queries — never interpolate user input into SQL strings
- Add indexes on columns used in WHERE, ORDER BY, and JOIN clauses
- Use foreign keys with ON DELETE CASCADE where appropriate
- Scope all queries to the authenticated user's ID — never return other users' data
- Use transactions for operations that touch multiple tables

## API Routes
- Validate ALL inputs using Zod schemas before processing
- Always verify the user session before processing requests — return 401 if missing
- Return meaningful error messages with appropriate HTTP status codes
- Use `.LIMIT` on all list queries — never unbounded selects
- Never expose internal error details to the client in production

## Query Patterns
- Use SQL JOINs instead of N+1 query loops
- Use `unstable_cache` from Next.js for rarely-changing data
- Always handle and log database errors server-side

## Container & Environment
- Each service has its own `Dockerfile` in its own directory
- All services are wired together in `docker-compose.yml` at the repo root
- Environment variables passed via `.env` files — never hardcoded
- Service-to-service communication uses Docker internal network hostnames (e.g. `postgres`, `minio`, `redis`)
- Expose only necessary ports to the host

## Security
- Never hardcode secrets, passwords, or API keys in source code or Dockerfiles
- Use environment variables for all credentials
- Validate and sanitize all user input at the API boundary
- Use parameterized queries — the database driver handles escaping
- Hash passwords with bcrypt (cost factor ≥ 12) — never store plaintext
