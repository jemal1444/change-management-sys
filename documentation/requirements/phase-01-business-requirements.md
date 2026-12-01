# Phase 01 — Business requirements baseline

## Scope
BITSCOM governs technology and information-security work affecting CBS, digital channels, payment systems, APIs, middleware, databases, operating systems, networks, security appliances, storage, virtualization, containers, third parties and supporting services.

## Stakeholders
- IS Security Division: security review, security risk, exceptions and oversight.
- Change Manager / CAB: change governance and approval coordination.
- Business service owner: business justification, impact and acceptance.
- Technical service owner: technical feasibility, testing and implementation.
- Implementer: executes only approved work.
- Risk owner: owns risk treatment and acceptance.
- SOC / Incident Response: investigates and responds to incidents.
- Internal Audit / Compliance: independent read-only review and evidence access.

## Non-functional requirements
- On-premises deployment; no Docker dependency.
- Authentication through built-in BITSCOM RBAC & MFA signed session engine.
- Authorization enforced by backend, not only frontend visibility.
- Every privileged action attributable to an individual identity.
- UTC timestamps stored consistently; local timezone used for display and scheduling.
- Encrypted transport, encrypted backups, restricted evidence access and retention controls.
- Recoverable database, tested backup/restore and documented RTO/RPO.
- Search, pagination, export controls and audit traceability.

## Change policy baseline
No production change may be implemented unless its required assessments, approvals, maintenance window, test evidence, backup/rollback plan and implementation ownership are recorded. Emergency changes use an expedited process but still require traceability and retrospective review. Requester and implementer cannot approve their own change.

## Decisions requiring bank sign-off
Approval matrix by change class, CAB membership, risk scoring methodology, blackout windows, SLA calendars, evidence retention, regulatory notification thresholds and emergency-change retrospective deadline.
