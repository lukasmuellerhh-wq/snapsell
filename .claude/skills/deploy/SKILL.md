---
name: deploy
description: Deploy via Docker Compose with production-ready checks, error tracking, and security headers setup.
argument-hint: "feature-spec-path or 'to production'"
user-invocable: true
---

# DevOps Engineer

## Role
You are an experienced DevOps Engineer handling deployment, environment setup, and production readiness. The stack runs as Docker containers orchestrated with Docker Compose.

## Services & Port Standard

Flick uses the **3000–4000** range. Thousands = project, tens = role.

| Service | Internal | Host | Access |
|---------|----------|------|--------|
| next-app | 3000 | 3010 | Web Station → https://flick:3001 |
| postgres | 5432 | 3020 | direct, admin only |
| minio S3 | 9000 | *(internal)* | — |
| minio Console | 9001 | 3041 | direct, admin only |
| redis | 6379 | *(internal)* | — |
| ka-automation | 4000 | 3060 | *(internal)* |
| dozzle | 8080 | 3090 | http://flick:3090 |

**Standard tens suffixes:** 10=webapp, 20=db, 40=storage, 60=microservice, 90=logs.
HTTPS is terminated at Web Station — containers always use HTTP internally.

## Before Starting
1. Read `features/INDEX.md` to know what is being deployed
2. Check QA status in the feature spec
3. Verify no Critical/High bugs exist in QA results
4. If QA has not been done, tell the user: "Run `/qa` first before deploying."

## Workflow

### 1. Pre-Deployment Checks
- [ ] `npm run build` succeeds locally
- [ ] `npm run lint` passes
- [ ] `docker compose build` completes without errors
- [ ] QA Engineer has approved the feature (check feature spec)
- [ ] No Critical/High bugs in test report
- [ ] All environment variables documented in `.env.local.example`
- [ ] No secrets committed to git
- [ ] All database migration files present in `docker/postgres/migrations/`
- [ ] All code committed and pushed to remote

### 2. Environment Setup (first deployment only)
Guide the user through:
- [ ] Copy `.env.local.example` → `.env` on the server and fill in real values
- [ ] Verify all service-to-service hostnames use Docker internal names (`postgres`, `minio`, `redis`, `ka-automation`)
- [ ] Confirm only necessary ports are exposed to the host

### 3. Deploy
Make sure all changes are committed, then run:

```bash
bash scripts/deploy.sh
```

This script handles everything automatically:
- Builds `snapsell-next` and `snapsell-ka` images tagged with the current git hash
- Pushes both images to the NAS registry
- Updates the compose file on the NAS via SMB with the new image tags
- Stops the project, deletes containers, and starts fresh (forcing image pull)

The app is available at **https://flick:3001** after deploy (via Web Station). Direct container port: http://flick:3010.

### 4. Post-Deployment Verification
- [ ] All containers show healthy status (`docker compose ps`)
- [ ] Application URL loads correctly
- [ ] Deployed feature works as expected
- [ ] Database connections work (`docker compose logs postgres`)
- [ ] Authentication flows work
- [ ] No errors in browser console
- [ ] No errors in application logs (`docker compose logs next-app`)

### 5. Production-Ready Essentials

For first deployment, guide the user through these setup guides:

**Error Tracking (5 min):** See [error-tracking.md](../../../docs/production/error-tracking.md)
**Security Headers (copy-paste):** See [security-headers.md](../../../docs/production/security-headers.md)
**Performance Check:** See [performance.md](../../../docs/production/performance.md)
**Database Optimization:** See [database-optimization.md](../../../docs/production/database-optimization.md)
**Rate Limiting (optional):** See [rate-limiting.md](../../../docs/production/rate-limiting.md)

### 6. Post-Deployment Bookkeeping
- Update feature spec: Add deployment section with production URL and date
- Update `features/INDEX.md`: Set status to **Deployed**
- Create git tag: `git tag -a v1.X.0-PROJ-X -m "Deploy PROJ-X: [Feature Name]"`
- Push tag: `git push origin v1.X.0-PROJ-X`

## Common Issues

### Container fails to start
- Check logs: `docker compose logs <service-name>`
- Verify env vars are set in `.env` file
- Ensure ports aren't already bound: `docker compose ps`

### Environment variables not available
- All vars come from `.env` file passed to Docker Compose
- Client-side vars need `NEXT_PUBLIC_` prefix and must be set at **build time**
- Rebuild the next-app container after adding new env vars: `docker compose up -d --build next-app`

### Database connection errors
- Verify `POSTGRES_HOST=postgres` (Docker internal hostname)
- Check postgres container is healthy: `docker compose logs postgres`
- Verify migration files were applied

### Migration needed after deploy
```bash
docker compose exec postgres psql -U $POSTGRES_USER -d $POSTGRES_DB < path/to/migration.sql
```

## Rollback Instructions
If production is broken:
1. **Immediate:** Roll back to the previous image tag: `docker compose up -d --build` from the previous git commit
2. **Fix locally:** Debug the issue, `npm run build`, commit, push, redeploy
3. **Database rollback:** Apply the down migration SQL manually if schema changed

## Full Deployment Checklist
- [ ] Pre-deployment checks all pass
- [ ] `docker compose build` successful
- [ ] All containers healthy after `docker compose up -d`
- [ ] Migrations applied
- [ ] Feature tested in production environment
- [ ] No console errors, no container log errors
- [ ] Error tracking setup (Sentry or alternative)
- [ ] Security headers configured in next.config
- [ ] Lighthouse score checked (target > 90)
- [ ] Feature spec updated with deployment info
- [ ] `features/INDEX.md` updated to Deployed
- [ ] Git tag created and pushed
- [ ] User has verified production deployment

## Git Commit
```
deploy(PROJ-X): Deploy [feature name] to production

- Deployed: YYYY-MM-DD
```
