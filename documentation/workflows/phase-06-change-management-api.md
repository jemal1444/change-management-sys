# Phase 06 — Change Management reference API

Base path: `/api/v1/changes`

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/` | Create a draft change |
| GET | `/` | Paginated change search (`q`, `page`, `size`) |
| GET | `/{id}` | Retrieve a change |
| POST | `/{id}/submit` | Submit for assessment |
| POST | `/{id}/assess` | Record impact/risk assessment |
| POST | `/{id}/decisions` | Record ordered approval decision |
| POST | `/{id}/schedule` | Set approved maintenance window |
| POST | `/{id}/start` | Start approved implementation |
| POST | `/{id}/implementation` | Record implementation result and enter verification |
| POST | `/{id}/close` | Record post-implementation review and close |
| GET | `/{id}/approvals` | Approval history |
| GET | `/{id}/history` | Audit event history |

## Lifecycle
`DRAFT → ASSESSMENT → PENDING_APPROVAL → APPROVED → SCHEDULED → IMPLEMENTING → VERIFYING → COMPLETED`

Rejected changes enter `REJECTED`. Failed changes require a controlled recovery/closure procedure; this first API baseline does not yet implement the complete failure/rollback branch.

## Approval stages
`SECURITY → BUSINESS → TECHNICAL → CAB`

A stage cannot be approved before the previous stage. Duplicate decisions for a stage are rejected. The requester and implementer cannot approve their own change. A rejection sets the request to `REJECTED`.

## Example create request
```json
{
  "title": "CBS Oracle quarterly security patch",
  "description": "Apply approved database security patch to CBS production cluster.",
  "changeType": "CORE_BANKING",
  "priority": "HIGH",
  "businessService": "Core Banking",
  "affectedSystem": "CBS Oracle Database",
  "affectedAssets": "CBS-DB-PROD-01,CBS-DB-PROD-02",
  "requester": "requester.user",
  "implementer": "database.engineer",
  "businessOwner": "core.banking.owner",
  "technicalOwner": "database.operations.manager",
  "businessJustification": "Remediate vendor security advisory.",
  "implementationPlan": "Apply patch in approved maintenance window following vendor runbook.",
  "testPlan": "Validate in UAT, execute smoke tests and verify replication.",
  "rollbackPlan": "Restore verified backup or follow vendor rollback procedure.",
  "backupVerified": true,
  "plannedStart": "2026-12-05T01:00:00+03:00",
  "plannedEnd": "2026-12-05T03:00:00+03:00"
}
```

## Example assessment
```json
{
  "riskScore": 12,
  "securityImpact": "Reduces exposure to the published database vulnerability.",
  "businessImpact": "Potential planned CBS service interruption during maintenance."
}
```

## Example approval
```json
{
  "stage": "SECURITY",
  "decision": "APPROVE",
  "comments": "Security assessment reviewed; evidence and rollback plan checked."
}
```

## Production acceptance requirements still to complete
- Enforce Keycloak role/group authorization for each approval stage on the server.
- Resolve actor identity exclusively from the validated JWT; do not trust caller-supplied actor headers.
- Implement CAB quorum/majority rules and configurable approval routing by change class.
- Add attachment upload with malware scanning, content-type validation, SHA-256 and protected storage.
- Add blackout windows, calendar conflict detection and business calendars.
- Add change failure, rollback, emergency retrospective review and cancellation workflows.
- Add SLA timers, notifications, delegation, evidence retention and signed approval policies.
- Add frontend detail view, guided wizard, approval inbox, CAB board and change calendar.
- Add automated unit/integration/API/security tests and verify database migrations against supported PostgreSQL.
