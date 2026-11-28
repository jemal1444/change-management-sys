#!/usr/bin/env bash
set -euo pipefail
# Automated BITSCOM snapshot backup & retention (30 days)
BACKUP_DIR="${BITSCOM_DATA_DIR:-/var/lib/bitscom}/backups"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

mkdir -p "$BACKUP_DIR"
RESPONSE=$(curl -fsS -X POST http://127.0.0.1:3000/api/v1/deployment/backup \
  -H 'Content-Type: application/json' \
  -d '{"tag":"scheduled"}')

echo "Snapshot created: $RESPONSE"
find "$BACKUP_DIR" -type f -name 'bitscom-*.json' -mtime +"$RETENTION_DAYS" -delete
