# Deploying SnapSell to Synology NAS

Deployment target is a Synology NAS managed via **Container Manager** and **Web Station**.
The `docker compose` CLI is not available — all container operations use the DSM UI or the Synology HTTP API.

---

## Architecture

```
Dev machine  ──push──▶  Private registry (NAS :5050)
                                │
                         Container Manager pulls (127.0.0.1:5050)
                                │
                         snapsell project (next-app, postgres, minio, redis, ka-automation)
                                │
                         Web Station reverse proxy (:1332)
```

The registry runs on the NAS itself. The dev machine pushes to `192.168.2.34:5050`; the NAS pulls via `127.0.0.1:5050`. Docker automatically trusts `127.0.0.1` as an insecure (HTTP) registry — no daemon config needed.

---

## One-time setup

### 1. Private registry (standalone project)

1. Create folder `\\naslikethis\docker\registry\`
2. Copy `docker-compose.registry.yml` into it
3. Container Manager → **Project** → **Create**
   - Name: `container-registry`, Path: `/volume1/docker/registry`
4. **Build** the project — registry is now available at `192.168.2.34:5050`

**Allow insecure registry on Docker Desktop (dev machine):**

Docker Desktop → Settings → **Docker Engine** — add to the JSON:
```json
{
  "insecure-registries": ["192.168.2.34:5050"]
}
```
Apply & Restart.

### 2. snapsell project

1. Create folder `\\naslikethis\docker\snapsell\`
2. Copy these files into it:
   - `docker-compose.nas.yml` → rename to `docker-compose.yml`
   - `docker/postgres/migrations/` (preserve folder structure)
   - `.env` (copy from `.env.production.example`, fill in real values)
3. Container Manager → **Project** → **Create**
   - Name: `snapsell`, Path: `/volume1/docker/snapsell`
4. Click **Build** — Container Manager reads the compose file, pulls images from `127.0.0.1:5050`, and starts all services

### 3. Web Station reverse proxy

Web Station → **Web Service Portal** → **Create** → **Web Application Portal**:
- Service: `snapsell_next-app_1` (or whichever container name Container Manager assigns)
- Port: `1332`
- Backend port: `3000`

### 4. DSM deploy user

A dedicated `deploy` DSM user is used by `scripts/deploy.sh` to call the Synology API:

1. Control Panel → **User & Group** → **Create**
   - Username: `deploy`, strong password
   - Groups: `users` only (not `administrators`)
   - Application Privileges: **Container Manager** only
2. Disable 2FA for this account: User → **Edit** → **Security** tab
3. Fill in `NAS_DSM_URL`, `NAS_USER=deploy`, `NAS_PASS` in `.env`

---

## Deploying an update

### Build & push (dev machine)

```bash
./scripts/build-images.sh
```

Builds both images tagged for `192.168.2.34:5050` and pushes them to the registry.

### Restart on NAS (automated)

```bash
./scripts/deploy.sh
```

Authenticates to the DSM API, stops the `snapsell` project, and starts it again. On start, `pull_policy: always` causes Container Manager to pull the latest images from `127.0.0.1:5050` before launching containers.

### After changing `docker-compose.yml` on the NAS

If you update the compose file itself (not just images), the API stop/start is not enough — Container Manager won't re-read the file. Instead:

Container Manager → **Project** → `snapsell` → **Build**

This re-reads the compose file, pulls any changed images, and restarts all services. Only needed when the compose file itself changes.

---

## Checking logs

Container Manager → **Project** → `snapsell` → select a container → **Details** → **Log** tab.
