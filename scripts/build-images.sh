#!/usr/bin/env bash
# build-images.sh — Build SnapSell Docker images, tag with git hash, and push to the NAS registry.
# Run from Git Bash or PowerShell with Docker Desktop running.
#
# After pushing, run scripts/deploy.sh to update the compose file and restart on the NAS.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REGISTRY="${REGISTRY:-192.168.2.34:5050}"
TAG="$(git -C "${REPO_ROOT}" rev-parse --short HEAD)"

if ! docker info > /dev/null 2>&1; then
  echo "ERROR: Docker is not running. Start Docker Desktop and try again."
  exit 1
fi

APP_URL="${NEXT_PUBLIC_APP_URL:-http://snapsell:1332}"

echo "==> Building snapsell-next:${TAG} (NEXT_PUBLIC_APP_URL=${APP_URL})..."
docker build \
  --build-arg NEXT_PUBLIC_APP_URL="${APP_URL}" \
  -t "${REGISTRY}/snapsell-next:${TAG}" \
  -t "${REGISTRY}/snapsell-next:latest" \
  "${REPO_ROOT}"

echo "==> Building snapsell-ka:${TAG}..."
docker build \
  -t "${REGISTRY}/snapsell-ka:${TAG}" \
  -t "${REGISTRY}/snapsell-ka:latest" \
  "${REPO_ROOT}/ka-automation"

echo "==> Pushing to registry ${REGISTRY}..."
docker push "${REGISTRY}/snapsell-next:${TAG}"
docker push "${REGISTRY}/snapsell-next:latest"
docker push "${REGISTRY}/snapsell-ka:${TAG}"
docker push "${REGISTRY}/snapsell-ka:latest"

echo ""
echo "==> Done. Images tagged ${TAG}. Run ./scripts/deploy.sh to deploy."
