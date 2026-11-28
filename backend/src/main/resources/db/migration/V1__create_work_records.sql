CREATE TABLE work_records (
  id BIGSERIAL PRIMARY KEY,
  record_key VARCHAR(32) NOT NULL UNIQUE,
  record_type VARCHAR(20) NOT NULL CHECK (record_type IN ('CHANGE','RISK','INCIDENT','PATCH','TICKET','ASSET')),
  title VARCHAR(240) NOT NULL,
  description TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'NEW',
  priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
  service VARCHAR(120),
  affected_asset VARCHAR(120),
  owner VARCHAR(120),
  requester VARCHAR(120),
  due_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX idx_records_type_status ON work_records(record_type,status);
CREATE INDEX idx_records_created ON work_records(created_at DESC);
CREATE INDEX idx_records_title_lower ON work_records(lower(title));
