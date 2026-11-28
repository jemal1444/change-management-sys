-- Phase 01-05 master data, identity mapping, workflow, SLA and evidence foundation.
CREATE TABLE departments (
 id UUID PRIMARY KEY, code VARCHAR(40) NOT NULL UNIQUE, name VARCHAR(160) NOT NULL,
 parent_id UUID REFERENCES departments(id), active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE app_users (
 id UUID PRIMARY KEY, identity_subject VARCHAR(200) NOT NULL UNIQUE, username VARCHAR(160) NOT NULL UNIQUE,
 display_name VARCHAR(200) NOT NULL, email VARCHAR(254), department_id UUID REFERENCES departments(id),
 enabled BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE app_roles (id UUID PRIMARY KEY, code VARCHAR(80) NOT NULL UNIQUE, name VARCHAR(160) NOT NULL);
CREATE TABLE app_permissions (id UUID PRIMARY KEY, code VARCHAR(120) NOT NULL UNIQUE, description TEXT);
CREATE TABLE user_roles (user_id UUID NOT NULL REFERENCES app_users(id), role_id UUID NOT NULL REFERENCES app_roles(id), PRIMARY KEY(user_id,role_id));
CREATE TABLE role_permissions (role_id UUID NOT NULL REFERENCES app_roles(id), permission_id UUID NOT NULL REFERENCES app_permissions(id), PRIMARY KEY(role_id,permission_id));
CREATE TABLE business_services (
 id UUID PRIMARY KEY, service_code VARCHAR(60) NOT NULL UNIQUE, name VARCHAR(180) NOT NULL,
 criticality VARCHAR(20) NOT NULL CHECK (criticality IN ('CRITICAL','HIGH','MEDIUM','LOW')),
 business_owner VARCHAR(160), technical_owner VARCHAR(160), active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE configuration_items (
 id UUID PRIMARY KEY, ci_code VARCHAR(100) NOT NULL UNIQUE, name VARCHAR(200) NOT NULL,
 ci_type VARCHAR(60) NOT NULL, environment VARCHAR(30), hostname VARCHAR(200), ip_address INET,
 business_service_id UUID REFERENCES business_services(id), criticality VARCHAR(20), owner VARCHAR(160),
 version VARCHAR(100), location VARCHAR(160), lifecycle_status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE ci_relationships (
 parent_ci_id UUID NOT NULL REFERENCES configuration_items(id), child_ci_id UUID NOT NULL REFERENCES configuration_items(id),
 relationship_type VARCHAR(40) NOT NULL, PRIMARY KEY(parent_ci_id,child_ci_id,relationship_type), CHECK(parent_ci_id <> child_ci_id)
);
CREATE TABLE workflow_definitions (
 id UUID PRIMARY KEY, workflow_code VARCHAR(80) NOT NULL, version INTEGER NOT NULL,
 module_code VARCHAR(50) NOT NULL, definition_json JSONB NOT NULL, active BOOLEAN NOT NULL DEFAULT FALSE,
 created_by VARCHAR(160) NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(workflow_code,version)
);
CREATE TABLE workflow_instances (
 id UUID PRIMARY KEY, workflow_definition_id UUID NOT NULL REFERENCES workflow_definitions(id),
 module_code VARCHAR(50) NOT NULL, record_id UUID NOT NULL, current_step VARCHAR(80) NOT NULL,
 state VARCHAR(30) NOT NULL, started_by VARCHAR(160) NOT NULL, started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 completed_at TIMESTAMPTZ
);
CREATE INDEX ix_workflow_record ON workflow_instances(module_code,record_id);
CREATE TABLE sla_policies (
 id UUID PRIMARY KEY, policy_code VARCHAR(80) NOT NULL UNIQUE, module_code VARCHAR(50) NOT NULL,
 priority VARCHAR(20) NOT NULL, response_minutes INTEGER NOT NULL CHECK(response_minutes>0),
 resolution_minutes INTEGER NOT NULL CHECK(resolution_minutes>0), business_calendar VARCHAR(80), active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE evidence_objects (
 id UUID PRIMARY KEY, module_code VARCHAR(50) NOT NULL, record_id UUID NOT NULL, file_name VARCHAR(255) NOT NULL,
 media_type VARCHAR(160), size_bytes BIGINT NOT NULL CHECK(size_bytes>=0), sha256 CHAR(64) NOT NULL,
 storage_key VARCHAR(500) NOT NULL, uploaded_by VARCHAR(160) NOT NULL, uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 classification VARCHAR(30) NOT NULL DEFAULT 'INTERNAL'
);
CREATE INDEX ix_evidence_record ON evidence_objects(module_code,record_id);
CREATE TABLE notification_outbox (
 id UUID PRIMARY KEY, event_type VARCHAR(100) NOT NULL, recipient VARCHAR(254) NOT NULL,
 payload JSONB NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'PENDING', attempts INTEGER NOT NULL DEFAULT 0,
 next_attempt_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), sent_at TIMESTAMPTZ
);
CREATE INDEX ix_notification_pending ON notification_outbox(status,next_attempt_at);
-- Enforce append-only behavior for change audit events at the database layer.
CREATE OR REPLACE FUNCTION bitscom_reject_audit_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'BITSCOM audit events are append-only'; END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_change_audit_immutable BEFORE UPDATE OR DELETE ON change_audit_events
FOR EACH ROW EXECUTE FUNCTION bitscom_reject_audit_mutation();
