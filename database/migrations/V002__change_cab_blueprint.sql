-- BITSCOM Banking IT Change Management & CAB System Blueprint (V002)
-- Extends V001 change_requests & change_approvals for ISO 27001 / PCI-DSS / Central Bank operational resilience

ALTER TABLE change_requests
  ADD COLUMN IF NOT EXISTS change_category VARCHAR(64) DEFAULT 'Core Banking',
  ADD COLUMN IF NOT EXISTS risk_level VARCHAR(16) DEFAULT 'MEDIUM',
  ADD COLUMN IF NOT EXISTS risk_matrix JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS regulatory_flag BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS regulatory_scope TEXT,
  ADD COLUMN IF NOT EXISTS freeze_checked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS freeze_status VARCHAR(64) DEFAULT 'CLEAR',
  ADD COLUMN IF NOT EXISTS backup_snapshot_ref VARCHAR(160),
  ADD COLUMN IF NOT EXISTS rollback_plan TEXT,
  ADD COLUMN IF NOT EXISTS backout_trigger_time VARCHAR(120),
  ADD COLUMN IF NOT EXISTS rollback_duration VARCHAR(64),
  ADD COLUMN IF NOT EXISTS uat_signoff_ref VARCHAR(160),
  ADD COLUMN IF NOT EXISTS security_clearance_id VARCHAR(160),
  ADD COLUMN IF NOT EXISTS post_change_validation TEXT,
  ADD COLUMN IF NOT EXISTS dr_standby_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS cab_routing_tier VARCHAR(64),
  ADD COLUMN IF NOT EXISTS actual_start TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS actual_end TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS downtime_minutes INTEGER NOT NULL DEFAULT 0;

ALTER TABLE change_approvals
  ADD COLUMN IF NOT EXISTS conditions TEXT;

CREATE TABLE IF NOT EXISTS change_affected_assets (
  id UUID PRIMARY KEY,
  change_id UUID NOT NULL REFERENCES change_requests(id) ON DELETE CASCADE,
  asset_id VARCHAR(80) NOT NULL,
  asset_name VARCHAR(160) NOT NULL,
  environment VARCHAR(16) NOT NULL DEFAULT 'PROD',
  ip_hostname VARCHAR(160),
  criticality_tier VARCHAR(32) NOT NULL DEFAULT 'TIER-1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_change_affected_assets_change_id
  ON change_affected_assets(change_id);

CREATE TABLE IF NOT EXISTS change_evidence_attachments (
  id UUID PRIMARY KEY,
  change_id UUID NOT NULL REFERENCES change_requests(id) ON DELETE CASCADE,
  evidence_type VARCHAR(48) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_hash_sha256 CHAR(64) NOT NULL,
  uploaded_by VARCHAR(160) NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_change_evidence_change_id
  ON change_evidence_attachments(change_id);

CREATE TABLE IF NOT EXISTS change_pir (
  id UUID PRIMARY KEY,
  change_id UUID NOT NULL UNIQUE REFERENCES change_requests(id) ON DELETE CASCADE,
  outcome VARCHAR(40) NOT NULL,
  started_on_time BOOLEAN NOT NULL DEFAULT TRUE,
  ended_within_window BOOLEAN NOT NULL DEFAULT TRUE,
  app_health_passed BOOLEAN NOT NULL DEFAULT TRUE,
  core_reconciliation VARCHAR(8) NOT NULL DEFAULT 'NA',
  siem_logs_normal BOOLEAN NOT NULL DEFAULT TRUE,
  root_cause_summary TEXT,
  corrective_actions TEXT,
  incident_id VARCHAR(80),
  change_manager_signoff VARCHAR(160),
  infosec_signoff VARCHAR(160),
  system_owner_signoff VARCHAR(160),
  completed_by VARCHAR(160) NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
