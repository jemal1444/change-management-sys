#!/usr/bin/env bash
set -euo pipefail
curl -fsS http://127.0.0.1:3000/api/health
echo ""
curl -fsS http://127.0.0.1:3000/actuator/health
echo ""
