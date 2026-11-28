CREATE TABLE change_requests (
 id UUID PRIMARY KEY, change_key VARCHAR(32) NOT NULL UNIQUE, title VARCHAR(200) NOT NULL,
 description TEXT NOT NULL, change_type VARCHAR(32) NOT NULL, status VARCHAR(32) NOT NULL DEFAULT 'DRAFT', priority VARCHAR(20) NOT NULL,
 business_service VARCHAR(160), affected_system VARCHAR(160), affected_assets TEXT, requester VARCHAR(160) NOT NULL,
 implementer VARCHAR(160), business_owner VARCHAR(160), technical_owner VARCHAR(160), business_justification TEXT,
 implementation_plan TEXT, test_plan TEXT, test_evidence_ref VARCHAR(500), rollback_plan TEXT, backup_verified BOOLEAN NOT NULL DEFAULT FALSE,
 security_impact TEXT, business_impact TEXT, risk_score INTEGER CHECK (risk_score BETWEEN 1 AND 25),
 planned_start TIMESTAMPTZ, planned_end TIMESTAMPTZ, actual_start TIMESTAMPTZ, actual_end TIMESTAMPTZ,
 implementation_result TEXT, post_review TEXT, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX ix_change_status ON change_requests(status);
CREATE INDEX ix_change_service ON change_requests(business_service);
CREATE INDEX ix_change_window ON change_requests(planned_start, planned_end);
CREATE TABLE change_approvals (
 id UUID PRIMARY KEY, change_id UUID NOT NULL REFERENCES change_requests(id), stage VARCHAR(40) NOT NULL,
 approver VARCHAR(160) NOT NULL, decision VARCHAR(24) NOT NULL CHECK (decision IN ('APPROVE','REJECT')),
 comments TEXT, decided_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX ux_change_approval_stage ON change_approvals(change_id,stage);
CREATE TABLE change_audit_events (
 id UUID PRIMARY KEY, change_id UUID NOT NULL REFERENCES change_requests(id), actor VARCHAR(160) NOT NULL,
 action VARCHAR(60) NOT NULL, details TEXT, occurred_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX ix_change_audit_change ON change_audit_events(change_id,occurred_at);
