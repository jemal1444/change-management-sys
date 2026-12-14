-- BITSCOM Enterprise Change Management & Master Change Calendar (V003)
-- Supports Expedited changes, 12-item Go/No-Go Readiness Gate, Independent Validation,
-- Master Change Calendar, Freeze Windows & Immutable State Transitions

ALTER TABLE change_requests
  ADD COLUMN IF NOT EXISTS current_state_desc TEXT,
  ADD COLUMN IF NOT EXISTS proposed_state_desc TEXT,
  ADD COLUMN IF NOT EXISTS expected_downtime_minutes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS inherent_risk VARCHAR(16),
  ADD COLUMN IF NOT EXISTS residual_risk VARCHAR(16),
  ADD COLUMN IF NOT EXISTS go_no_go_status VARCHAR(24) DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS go_no_go_checklist JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS validation_result VARCHAR(32),
  ADD COLUMN IF NOT EXISTS validator_id VARCHAR(160),
  ADD COLUMN IF NOT EXISTS screening_decision VARCHAR(32),
  ADD COLUMN IF NOT EXISTS screening_notes TEXT;

ALTER TABLE change_pir
  ADD COLUMN IF NOT EXISTS assessment_answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS cmdb_updated BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS change_freeze_windows (
  id VARCHAR(32) PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  window_rule VARCHAR(160) NOT NULL,
  freeze_type VARCHAR(48) NOT NULL,
  scope VARCHAR(160) NOT NULL,
  reason TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS change_calendar (
  id UUID PRIMARY KEY,
  change_id UUID NOT NULL UNIQUE REFERENCES change_requests(id) ON DELETE CASCADE,
  change_key VARCHAR(40) NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  window_end TIMESTAMPTZ NOT NULL,
  eat_label VARCHAR(80),
  is_core_banking BOOLEAN NOT NULL DEFAULT FALSE,
  conflict_status VARCHAR(48) NOT NULL DEFAULT 'CLEAR',
  conflict_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_change_calendar_window
  ON change_calendar(window_start, window_end);

CREATE TABLE IF NOT EXISTS change_readiness_checks (
  id UUID PRIMARY KEY,
  change_id UUID NOT NULL REFERENCES change_requests(id) ON DELETE CASCADE,
  decision VARCHAR(24) NOT NULL,
  completed_count INTEGER NOT NULL DEFAULT 0,
  checklist_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  checked_by VARCHAR(160) NOT NULL,
  notes TEXT,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS change_state_history (
  id UUID PRIMARY KEY,
  change_id UUID NOT NULL REFERENCES change_requests(id) ON DELETE CASCADE,
  from_status VARCHAR(48),
  to_status VARCHAR(48) NOT NULL,
  actor VARCHAR(160) NOT NULL,
  actor_role VARCHAR(80),
  rationale TEXT,
  transitioned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_change_state_history_change_id
  ON change_state_history(change_id, transitioned_at DESC);
