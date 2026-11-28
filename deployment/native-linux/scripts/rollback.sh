#!/usr/bin/env bash
set -euo pipefail
TARGET="${1:?target release path required}"
[[ -f "$TARGET/server.js" ]] || { echo "Target release server.js missing in $TARGET"; exit 1; }
[[ -d "$TARGET/frontend/dist" ]] || { echo "Target release frontend/dist missing in $TARGET"; exit 1; }
sudo ln -sfn "$TARGET" /opt/bitscom/current
sudo systemctl restart bitscom
sleep 3
curl -fsS http://127.0.0.1:3000/api/health
echo ""
echo "Rollback to $TARGET verified healthy"
