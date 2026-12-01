-- BITSCOM Enterprise PostgreSQL Production Schema (V001)
-- Compatible with PostgreSQL 15+ / 16 HA

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(32) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rbac_users (
  id UUID PRIMARY KEY,
  email VARCHAR(160) NOT NULL UNIQUE,
  display_name VARCHAR(120) NOT NULL,
  role VARCHAR(64) NOT NULL,
  department VARCHAR(100) NOT NULL DEFAULT 'IS Security',
  password_hash TEXT NOT NULL,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_secret_enc TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS work_records (
  id BIGINT PRIMARY KEY,
  record_key VARCHAR(40) NOT NULL UNIQUE,
  type VARCHAR(24) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  status VARCHAR(32) NOT NULL,
  priority VARCHAR(24) NOT NULL,
  service VARCHAR(120),
  affected_asset VARCHAR(120),
  owner VARCHAR(120),
  requester VARCHAR(160),
  due_date TIMESTAMPTZ,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  version INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS change_requests (
  id UUID PRIMARY KEY,
  change_key VARCHAR(40) NOT NULL UNIQUE,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  change_type VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL,
  priority VARCHAR(24) NOT NULL,
  business_service VARCHAR(120),
  affected_system VARCHAR(120),
  affected_assets TEXT,
  requester VARCHAR(160) NOT NULL,
  implementer VARCHAR(160),
  risk_score INTEGER,
  backup_verified BOOLEAN NOT NULL DEFAULT FALSE,
  planned_start TIMESTAMPTZ,
  planned_end TIMESTAMPTZ,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS change_approvals (
  id UUID PRIMARY KEY,
  change_id UUID NOT NULL REFERENCES change_requests(id) ON DELETE CASCADE,
  stage VARCHAR(32) NOT NULL,
  approver VARCHAR(160) NOT NULL,
  approver_role VARCHAR(64) NOT NULL,
  decision VARCHAR(16) NOT NULL,
  comments TEXT,
  decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS evidence_files (
  id UUID PRIMARY KEY,
  entity_type VARCHAR(32) NOT NULL,
  entity_id VARCHAR(80) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(128) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  size_bytes BIGINT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  scan_status VARCHAR(24) NOT NULL,
  uploaded_by VARCHAR(160) NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS immutable_audit_log (
  seq BIGSERIAL PRIMARY KEY,
  event_id UUID NOT NULL UNIQUE,
  actor VARCHAR(160) NOT NULL,
  actor_role VARCHAR(64) NOT NULL,
  action VARCHAR(80) NOT NULL,
  resource_type VARCHAR(64) NOT NULL,
  resource_id VARCHAR(120) NOT NULL,
  outcome VARCHAR(24) NOT NULL,
  details TEXT,
  prev_hash CHAR(64) NOT NULL,
  entry_hash CHAR(64) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION bitscom_prevent_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'BITSCOM immutable_audit_log is strictly append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_audit_no_update ON immutable_audit_log;
CREATE TRIGGER trg_immutable_audit_no_update
  BEFORE UPDATE OR DELETE ON immutable_audit_log
  FOR EACH ROW EXECUTE FUNCTION bitscom_prevent_audit_mutation();

CREATE TABLE IF NOT EXISTS state_snapshots (
  snapshot_key VARCHAR(64) PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
