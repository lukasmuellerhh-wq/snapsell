#!/usr/bin/env bash
# deploy.sh — Restart the snapsell project on the NAS via Synology DSM API.
# Images are pulled automatically on start via pull_policy: always in docker-compose.nas.yml.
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
BASE="${NAS_DSM_URL}/webapi/entry.cgi"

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

echo "==> Starting project ${PROJECT_NAME} (will pull latest images)..."
curl -sf "${BASE}?api=SYNO.Docker.Project&version=1&method=start&id=%22${PROJECT_ID}%22&_sid=${SID}" \
  | jq -e '.success' > /dev/null

echo ""
echo "==> Done. App restarting at http://snapsell:1332"
