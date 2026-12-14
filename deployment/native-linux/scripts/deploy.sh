#!/usr/bin/env bash
set -euo pipefail
# Usage: deploy.sh <release-version> <artifact-dir>
VERSION="${1:?release version required}"
ARTIFACT_DIR="${2:?artifact directory required}"
BASE=/opt/bitscom
RELEASE="$BASE/releases/$VERSION"

[[ -f "$ARTIFACT_DIR/server.js" ]] || { echo "server.js missing in $ARTIFACT_DIR"; exit 1; }
[[ -d "$ARTIFACT_DIR/server" ]] || { echo "server/ directory missing in $ARTIFACT_DIR"; exit 1; }
[[ -f "$ARTIFACT_DIR/package.json" ]] || { echo "package.json missing in $ARTIFACT_DIR"; exit 1; }
[[ -f "$ARTIFACT_DIR/frontend/dist/index.html" ]] || { echo "frontend/dist/index.html missing in $ARTIFACT_DIR"; exit 1; }

# Pre-deploy backup snapshot if service is already running
if curl -fsS -X POST http://127.0.0.1:3000/api/v1/deployment/backup \
  -H 'Content-Type: application/json' \
  -d "{\"tag\":\"pre-$VERSION\"}" >/dev/null 2>&1; then
  echo "Pre-deployment backup snapshot created"
fi

sudo install -d -o bitscom -g bitscom "$RELEASE"
sudo cp -a "$ARTIFACT_DIR/." "$RELEASE/"
if [[ ! -d "$RELEASE/node_modules" ]]; then
  (cd "$RELEASE" && sudo -u bitscom npm ci --omit=dev)
fi
sudo chown -R bitscom:bitscom "$RELEASE"

PREVIOUS=$(readlink -f "$BASE/current" || true)
sudo ln -sfn "$RELEASE" "$BASE/current"
sudo systemctl restart bitscom
sleep 3

if ! curl -fsS http://127.0.0.1:3000/api/health >/dev/null; then
  echo "Health check failed; reverting symlink to $PREVIOUS"
  if [[ -n "$PREVIOUS" ]]; then
    sudo ln -sfn "$PREVIOUS" "$BASE/current"
    sudo systemctl restart bitscom
  fi
  exit 1
fi

echo "Release $VERSION deployed cleanly on port 3000 and verified healthy"
