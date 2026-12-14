# Native Linux On-Premises Deployment (No Docker, No Keycloak)

Target OS: Oracle Linux / RHEL 8+ or Ubuntu LTS with `systemd`, `nginx`, and **Node.js 22 LTS** (with built-in RBAC, TOTP MFA session engine, and optional PostgreSQL 16 HA — zero Docker and zero Keycloak/LDAP dependencies).

## 1. Build Release Bundle

```bash
npm ci
npm run build
```

Stage a versioned release directory (e.g. `/tmp/bitscom-1.0.0`) containing:
- `server.js` and `server/` (RBAC, `MfaController`, `EvidenceController`, audit & policy engines)
- `package.json` and `package-lock.json` / `node_modules`
- `frontend/dist/`
- `deployment/` and `database/`

Expected server layout:

```text
/opt/bitscom/releases/1.0.0/server.js
/opt/bitscom/releases/1.0.0/frontend/dist/
/opt/bitscom/current -> /opt/bitscom/releases/1.0.0
/etc/bitscom/bitscom.env
/var/lib/bitscom/bitscom-state.json
/var/lib/bitscom/backups/
```

## 2. Provision Service User & Hardened Directories

```bash
sudo useradd --system --home /opt/bitscom --shell /sbin/nologin bitscom
sudo install -d -o bitscom -g bitscom /opt/bitscom/releases
sudo install -d -o bitscom -g bitscom /var/lib/bitscom /var/lib/bitscom/backups
sudo install -d -o bitscom -g bitscom /var/log/bitscom
sudo install -d -o root -g bitscom -m 0750 /etc/bitscom
sudo cp .env.example /etc/bitscom/bitscom.env
sudo chmod 0640 /etc/bitscom/bitscom.env
```

Set `NODE_ENV=production`, `PORT=3000`, `BITSCOM_DATA_DIR=/var/lib/bitscom`, and optionally `BITSCOM_DB_URL` in `/etc/bitscom/bitscom.env`.

## 3. Install systemd Service & Nginx TLS Proxy

```bash
sudo cp deployment/native-linux/systemd/bitscom.service /etc/systemd/system/bitscom.service
sudo systemctl daemon-reload
sudo systemctl enable --now bitscom
sudo systemctl status bitscom

sudo cp deployment/native-linux/nginx/bitscom.conf /etc/nginx/conf.d/bitscom.conf
sudo nginx -t && sudo systemctl reload nginx
```

## 4. Release, Automated Backup & Rollback

- Deploy release: `bash deployment/native-linux/scripts/deploy.sh 1.0.0 /tmp/bitscom-1.0.0`
- Health check: `bash deployment/native-linux/scripts/health-check.sh`
- Scheduled snapshot backup: `bash deployment/native-linux/scripts/backup.sh`
- Instant rollback: `bash deployment/native-linux/scripts/rollback.sh /opt/bitscom/releases/<prev>`
