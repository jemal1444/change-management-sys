# Native Linux deployment (no Docker)

Example target: Oracle Linux / RHEL-compatible Linux with systemd. Adjust package commands to your supported OS and bank standards.

## Build artifacts

```bash
cd backend && mvn clean package -DskipTests
cd ../frontend && npm ci && npm run build
```

Copy backend `backend/target/bitscom-1.0.0.jar` and frontend `frontend/dist/` to a versioned release folder on the server. Expected layout:

```text
/opt/bitscom/releases/1.0.0/bitscom-backend.jar
/opt/bitscom/releases/1.0.0/frontend/
/opt/bitscom/current -> releases/1.0.0
/etc/bitscom/bitscom.env
```

Create service user and directories:

```bash
sudo useradd --system --home /opt/bitscom --shell /sbin/nologin bitscom
sudo install -d -o bitscom -g bitscom /opt/bitscom/releases
sudo install -d -o bitscom -g bitscom /var/lib/bitscom
sudo install -d -o bitscom -g bitscom /var/log/bitscom
sudo install -d -o root -g bitscom -m 0750 /etc/bitscom
```

Configure PostgreSQL database, set `/etc/bitscom/bitscom.env` from `.env.example`, and configure `KEYCLOAK_ISSUER_URI` for the production profile. Use a secrets manager for credentials. Production must not run with the `dev` profile.

Install `bitscom.service` from `systemd/bitscom.service` to `/etc/systemd/system/`, edit Java path and release path as needed, then:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now bitscom
sudo systemctl status bitscom
```

Install Nginx configuration from `nginx/bitscom.conf` into `/etc/nginx/conf.d/`, update hostname and certificate paths, validate with `nginx -t`, then reload.

## Release and rollback

Use the included `scripts/deploy.sh` and `scripts/rollback.sh` after reviewing and adapting paths. Always deploy approved, scanned, signed release artifacts. Database migrations are forward-only; test migration compatibility and maintain a separately approved recovery plan.
