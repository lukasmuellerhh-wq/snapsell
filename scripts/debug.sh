#!/usr/bin/env bash
# debug.sh — Fetch logs from Dozzle for Claude debugging sessions.
#
# Usage:
#   bash scripts/debug.sh                          # last 50 error lines across all containers
#   bash scripts/debug.sh <item-id>                # all [event] lines for a specific item
#   bash scripts/debug.sh --container <name>       # raw logs for one container (e.g. ka-automation)
#   bash scripts/debug.sh --container <name> <id>  # container logs filtered by item ID

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "${REPO_ROOT}/.env" ]]; then
  set -a; source "${REPO_ROOT}/.env"; set +a
fi

DOZZLE_URL="${DOZZLE_URL:-http://flick:8080}"
DOZZLE_USERNAME="${DOZZLE_USERNAME:?DOZZLE_USERNAME is required}"
DOZZLE_PASSWORD="${DOZZLE_PASSWORD:?DOZZLE_PASSWORD is required}"
AUTH="${DOZZLE_USERNAME}:${DOZZLE_PASSWORD}"
LINES="${DOZZLE_LINES:-200}"

# Parse arguments
CONTAINER=""
ITEM_ID=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --container) CONTAINER="$2"; shift 2 ;;
    --lines) LINES="$2"; shift 2 ;;
    *) ITEM_ID="$1"; shift ;;
  esac
done

fetch_container_logs() {
  local name="$1"
  # Dozzle names containers as they appear in `docker ps`
  # Try both plain name and prefixed (flick-name-1)
  local id
  id=$(curl -sf -u "${AUTH}" "${DOZZLE_URL}/api/hosts/localhost/containers" \
    | jq -r --arg n "$name" \
      '.[] | select(.name == $n or .name == ("flick-" + $n + "-1") or (.name | test($n))) | .id' \
    | head -1)

  if [[ -z "$id" ]]; then
    echo "ERROR: container '$name' not found. Available containers:"
    curl -sf -u "${AUTH}" "${DOZZLE_URL}/api/hosts/localhost/containers" | jq -r '.[].name'
    exit 1
  fi

  echo "==> Logs for container: $name (id: ${id:0:12}...)"
  curl -sf -u "${AUTH}" "${DOZZLE_URL}/api/hosts/localhost/containers/${id}/logs?stdout=true&stderr=true&tail=${LINES}" \
    | jq -r '.[] | "\(.ts) \(.m)"' 2>/dev/null \
    || curl -sf -u "${AUTH}" "${DOZZLE_URL}/api/hosts/localhost/containers/${id}/logs?stdout=true&stderr=true&tail=${LINES}"
}

list_all_containers() {
  curl -sf -u "${AUTH}" "${DOZZLE_URL}/api/hosts/localhost/containers" \
    | jq -r '.[].name'
}

if [[ -n "$CONTAINER" ]]; then
  # Single container mode
  if [[ -n "$ITEM_ID" ]]; then
    echo "==> Filtering for itemId=${ITEM_ID} in container ${CONTAINER}"
    fetch_container_logs "$CONTAINER" | grep -i "$ITEM_ID" || echo "(no matches)"
  else
    fetch_container_logs "$CONTAINER"
  fi

elif [[ -n "$ITEM_ID" ]]; then
  # Filter all containers by item ID
  echo "==> Searching for itemId=${ITEM_ID} across all containers..."
  echo ""
  for name in $(list_all_containers); do
    RESULTS=$(fetch_container_logs "$name" 2>/dev/null | grep -i "$ITEM_ID" || true)
    if [[ -n "$RESULTS" ]]; then
      echo "--- $name ---"
      echo "$RESULTS"
      echo ""
    fi
  done

else
  # Default: show recent errors from next-app and ka-automation
  echo "==> Recent errors from next-app and ka-automation (last ${LINES} lines each):"
  echo ""
  for name in "next-app" "ka-automation"; do
    echo "--- $name ---"
    fetch_container_logs "$name" 2>/dev/null | grep -E '\[error\]|ERROR|Error|error' | tail -25 || echo "(no errors)"
    echo ""
  done
fi
