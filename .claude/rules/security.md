---
paths:
  - "src/app/api/**"
  - ".env*"
  - "docker-compose*"
  - "**/Dockerfile"
  - "next.config.*"
---

# Security Rules

## Secrets Management
- NEVER commit secrets, API keys, or credentials to git
- Use `.env.local` for local development (already in .gitignore)
- Use `.env` files passed to Docker Compose — never bake secrets into images
- Use `NEXT_PUBLIC_` prefix ONLY for values safe to expose in the browser
- Document all required env vars in `.env.local.example` with dummy values

## Input Validation
- Validate ALL user input on the server side with Zod
- Never trust client-side validation alone
- Sanitize data before database insertion
- Use parameterized queries — never string-interpolate user input into SQL

## Authentication
- Always verify the user session before processing API requests — return 401 if missing
- Verify the user owns the resource before returning or modifying it — return 403 if not
- Use short-lived JWTs; refresh tokens stored in httpOnly cookies
- Implement rate limiting on authentication endpoints
- Hash passwords with bcrypt (cost factor ≥ 12)

## Security Headers
- X-Frame-Options: DENY
- X-Content-Type-Options: nosniff
- Referrer-Policy: origin-when-cross-origin
- Strict-Transport-Security with includeSubDomains

## Code Review Triggers
- Any changes to authentication flow require explicit user approval
- Any changes to authorization / ownership checks require explicit user approval
- Any new environment variables must be documented in `.env.local.example`
