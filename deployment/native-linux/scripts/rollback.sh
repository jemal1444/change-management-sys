#!/usr/bin/env bash
set -euo pipefail
TARGET="${1:?target release path required}"
[[ -f "$TARGET/bitscom-backend.jar" ]] || { echo "Target release missing"; exit 1; }
sudo ln -sfn "$TARGET" /opt/bitscom/current
sudo systemctl restart bitscom
sleep 5
curl -fsS http://127.0.0.1:8080/actuator/health
