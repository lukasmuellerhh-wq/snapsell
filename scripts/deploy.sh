#!/usr/bin/env bash
# deploy.sh — Update compose file with the current git-hash image tag and restart via Synology DSM API.
# Each deploy uses a unique tag, forcing Container Manager to pull the new image from the registry.
# Requires: curl, jq
# Env vars: NAS_DSM_URL, NAS_USER, NAS_PASS (set in .env)

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "${REPO_ROOT}/.env" ]]; then
  set -a; source "${REPO_ROOT}/.env"; set +a
fi

NAS_DSM_URL="${NAS_DSM_URL:-http://192.168.2.34:5000}"
NAS_USER="${NAS_USER:-admin}"
NAS_PASS="${NAS_PASS:?NAS_PASS is required}"
PROJECT_NAME="${PROJECT_NAME:-snapsell}"
REGISTRY="${REGISTRY:-192.168.2.34:5050}"
TAG="$(git -C "${REPO_ROOT}" rev-parse --short HEAD)"
NAS_COMPOSE="//naslikethis/docker/snapsell/docker-compose.yml"
BASE="${NAS_DSM_URL}/webapi/entry.cgi"

# Update the image tags in the NAS compose file to the current git hash.
# This ensures Container Manager always pulls a fresh image (unknown tag = cache miss).
echo "==> Updating compose file to tag ${TAG}..."
sed -i \
  -e "s|127.0.0.1:5050/snapsell-next:[^ ]*|127.0.0.1:5050/snapsell-next:${TAG}|g" \
  -e "s|127.0.0.1:5050/snapsell-ka:[^ ]*|127.0.0.1:5050/snapsell-ka:${TAG}|g" \
  "${NAS_COMPOSE}"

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

echo "==> Looking up project '${PROJECT_NAME}'..."
PROJECT_ID=$(curl -sf "${BASE}?api=SYNO.Docker.Project&version=1&method=list&_sid=${SID}" \
  | jq -r --arg n "$PROJECT_NAME" '.data | to_entries[] | select(.value.name == $n) | .key')

if [[ -z "$PROJECT_ID" || "$PROJECT_ID" == "null" ]]; then
  echo "ERROR: project '${PROJECT_NAME}' not found in Container Manager."
  exit 1
fi

echo "==> Stopping project ${PROJECT_NAME}..."
curl -sf "${BASE}?api=SYNO.Docker.Project&version=1&method=stop&id=%22${PROJECT_ID}%22&_sid=${SID}" \
  | jq -e '.success' > /dev/null

sleep 5

echo "==> Starting project ${PROJECT_NAME} (pulling ${TAG})..."
curl -sf "${BASE}?api=SYNO.Docker.Project&version=1&method=start&id=%22${PROJECT_ID}%22&_sid=${SID}" \
  | jq -e '.success' > /dev/null

echo ""
echo "==> Done. Deployed tag ${TAG} to http://snapsell:1332"
