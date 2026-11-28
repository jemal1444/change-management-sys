#!/usr/bin/env bash
set -euo pipefail
# Usage: deploy.sh <release-version> <artifact-dir>
VERSION="${1:?release version required}"
ARTIFACT_DIR="${2:?artifact directory required}"
BASE=/opt/bitscom
RELEASE="$BASE/releases/$VERSION"
[[ -f "$ARTIFACT_DIR/bitscom-backend.jar" ]] || { echo "Backend JAR missing"; exit 1; }
[[ -d "$ARTIFACT_DIR/frontend" ]] || { echo "Frontend directory missing"; exit 1; }
sudo install -d -o bitscom -g bitscom "$RELEASE"
sudo install -o bitscom -g bitscom -m 0640 "$ARTIFACT_DIR/bitscom-backend.jar" "$RELEASE/bitscom-backend.jar"
sudo cp -a "$ARTIFACT_DIR/frontend/." "$RELEASE/frontend/" 2>/dev/null || { sudo install -d -o bitscom -g bitscom "$RELEASE/frontend"; sudo cp -a "$ARTIFACT_DIR/frontend/." "$RELEASE/frontend/"; }
sudo chown -R bitscom:bitscom "$RELEASE"
PREVIOUS=$(readlink -f "$BASE/current" || true)
sudo ln -sfn "$RELEASE" "$BASE/current"
sudo systemctl restart bitscom
sleep 5
if ! curl -fsS http://127.0.0.1:8080/actuator/health >/dev/null; then
  echo "Health check failed; reverting symlink"
  if [[ -n "$PREVIOUS" ]]; then sudo ln -sfn "$PREVIOUS" "$BASE/current"; sudo systemctl restart bitscom; fi
  exit 1
fi
echo "Release $VERSION deployed and health check passed"
