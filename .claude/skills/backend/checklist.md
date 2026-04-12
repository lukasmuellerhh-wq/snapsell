# Backend Implementation Checklist

## Core Checklist
- [ ] Checked existing tables/APIs via git before creating new ones
- [ ] SQL migration file created in `docker/postgres/migrations/`
- [ ] Indexes created on performance-critical columns (WHERE, ORDER BY, JOIN)
- [ ] Foreign keys set with appropriate ON DELETE behavior
- [ ] All queries scoped to the authenticated user's ID
- [ ] All planned API endpoints implemented in `/src/app/api/`
- [ ] User session verified before every request (401 if missing, 403 if unauthorized)
- [ ] Input validation with Zod on all POST/PUT requests
- [ ] All queries use parameterized placeholders (no string interpolation)
- [ ] Meaningful error messages with correct HTTP status codes
- [ ] No TypeScript errors in API routes
- [ ] All endpoints tested manually
- [ ] No hardcoded secrets in source code
- [ ] Frontend connected to real API endpoints
- [ ] User has reviewed and approved

## Verification (run before marking complete)
- [ ] `npm run build` passes without errors
- [ ] All acceptance criteria from feature spec addressed in API
- [ ] All API endpoints return correct status codes (test with curl or browser)
- [ ] `features/INDEX.md` status updated to "In Progress"
- [ ] Code committed to git

## Performance Checklist
- [ ] All frequently filtered columns have indexes
- [ ] No N+1 queries (use SQL JOINs instead of query loops)
- [ ] All list queries use LIMIT
- [ ] Zod validation on all write endpoints
- [ ] Slow queries cached where appropriate (optional for MVP)
- [ ] Rate limiting on public-facing APIs (optional for MVP)
