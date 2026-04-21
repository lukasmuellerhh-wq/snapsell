#!/usr/bin/env bash
# deploy.sh — Build images, push to NAS registry, update compose file via SMB, and restart via DSM API.
# Requires: curl, jq, docker
# Env vars: NAS_DSM_URL, NAS_USER, NAS_PASS, REGISTRY, PROJECT_NAME (set in .env)

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "${REPO_ROOT}/.env" ]]; then
  set -a; source "${REPO_ROOT}/.env"; set +a
fi

NAS_DSM_URL="${NAS_DSM_URL:-http://192.168.2.34:5000}"
NAS_USER="${NAS_USER:-admin}"
NAS_PASS="${NAS_PASS:?NAS_PASS is required}"
PROJECT_NAME="${PROJECT_NAME:-flick}"
REGISTRY="${REGISTRY:-192.168.2.34:5050}"
TAG="$(git -C "${REPO_ROOT}" rev-parse --short HEAD)"
NAS_COMPOSE="//naslikethis/docker/snapsell/docker-compose.yml"
BASE="${NAS_DSM_URL}/webapi/entry.cgi"

# ── 1. Build images ────────────────────────────────────────────────────────────
echo "==> Building snapsell-next:${TAG}..."
docker build -t "${REGISTRY}/snapsell-next:${TAG}" "${REPO_ROOT}"

echo "==> Building snapsell-ka:${TAG}..."
docker build -t "${REGISTRY}/snapsell-ka:${TAG}" "${REPO_ROOT}/ka-automation"

# ── 2. Push images to NAS registry ────────────────────────────────────────────
echo "==> Pushing snapsell-next:${TAG}..."
docker push "${REGISTRY}/snapsell-next:${TAG}"

echo "==> Pushing snapsell-ka:${TAG}..."
docker push "${REGISTRY}/snapsell-ka:${TAG}"

# ── 3. Update compose file on NAS via SMB ─────────────────────────────────────
echo "==> Updating compose file on NAS to tag ${TAG}..."
sed -i \
  -e "s|127.0.0.1:5050/snapsell-next:[^ ]*|127.0.0.1:5050/snapsell-next:${TAG}|g" \
  -e "s|127.0.0.1:5050/snapsell-ka:[^ ]*|127.0.0.1:5050/snapsell-ka:${TAG}|g" \
  "${NAS_COMPOSE}"
echo "    Image tags updated to ${TAG}"

# ── 4. Authenticate with DSM ──────────────────────────────────────────────────
echo "==> Authenticating with DSM..."
SID=$(curl -sf "${BASE}" \
  --data-urlencode "passwd=${NAS_PASS}" \
  --data "api=SYNO.API.Auth&version=6&method=login&account=${NAS_USER}&format=sid" \
  | jq -r '.data.sid')

if [[ -z "$SID" || "$SID" == "null" ]]; then
  echo "ERROR: DSM login failed. Check NAS_USER / NAS_PASS."
  exit 1
fi

cleanup() {
  curl -sf "${BASE}?api=SYNO.API.Auth&version=6&method=logout&_sid=${SID}" > /dev/null 2>&1 || true
}
trap cleanup EXIT

# ── 5. Look up project ────────────────────────────────────────────────────────
echo "==> Looking up project '${PROJECT_NAME}'..."
PROJECT_ID=$(curl -sf "${BASE}?api=SYNO.Docker.Project&version=1&method=list&_sid=${SID}" \
  | jq -r --arg n "$PROJECT_NAME" '.data | to_entries[] | select(.value.name == $n) | .key')

if [[ -z "$PROJECT_ID" || "$PROJECT_ID" == "null" ]]; then
  echo "ERROR: project '${PROJECT_NAME}' not found in Container Manager."
  exit 1
fi

# ── 6. Stop ───────────────────────────────────────────────────────────────────
echo "==> Stopping project ${PROJECT_NAME}..."
curl -sf "${BASE}?api=SYNO.Docker.Project&version=1&method=stop&id=%22${PROJECT_ID}%22&_sid=${SID}" \
  | jq '.success' > /dev/null || true

echo "==> Waiting for project to stop..."
for i in $(seq 1 6); do
  sleep 5
  STATE=$(curl -sf "${BASE}?api=SYNO.Docker.Project&version=1&method=list&_sid=${SID}" \
    | jq -r --arg n "$PROJECT_NAME" '.data | to_entries[] | select(.value.name == $n) | .value.status // "unknown"')
  echo "    status: ${STATE}"
  [[ "$STATE" == "STOPPED" || "$STATE" == "stopped" || "$STATE" == "" ]] && break
done

# ── 7. Delete containers (force image pull on next start) ─────────────────────
echo "==> Deleting containers to force image pull..."
CONTAINERS=$(curl -sf "${BASE}?api=SYNO.Docker.Container&version=1&method=list&_sid=${SID}" \
  | jq -r --arg p "${PROJECT_NAME}" \
    '[.data.containers[] | select(.labels["com.docker.compose.project"] == $p) | .name] | join(",")' 2>/dev/null || echo "")

if [[ -n "$CONTAINERS" && "$CONTAINERS" != "null" && "$CONTAINERS" != "" ]]; then
  echo "    Deleting: ${CONTAINERS}"
  NAMES_JSON="$(echo "$CONTAINERS" | jq -Rc '[split(",")[]]')"
  curl -sf "${BASE}" \
    --data "api=SYNO.Docker.Container&version=1&method=delete&_sid=${SID}" \
    --data-urlencode "names=${NAMES_JSON}" \
    | jq '.success' > /dev/null || echo "    (container delete returned non-success, continuing)"
  sleep 3
else
  echo "    No containers found — already clean."
fi

# ── 8. Start ──────────────────────────────────────────────────────────────────
echo "==> Starting project ${PROJECT_NAME} (pulling ${TAG})..."
curl -sf "${BASE}?api=SYNO.Docker.Project&version=1&method=start&id=%22${PROJECT_ID}%22&_sid=${SID}" \
  | jq -e '.success' > /dev/null

echo ""
echo "==> Done. Deployed tag ${TAG} to http://flick:3000"
