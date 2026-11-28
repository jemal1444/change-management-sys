# Phase 05 — Workflow and governance baseline

## Common capabilities
Workflow definitions are versioned. Instances retain the exact definition version used. Approval decisions record actor, stage, decision, comment and timestamp. Rejections require reasons. Re-submission after correction must be a new auditable transition. SLA timers use configurable business calendars and escalation policies.

## Change approval sequence
1. Requester submits a complete request.
2. Service/change manager validates completeness and classification.
3. Technical and business impact assessments are recorded.
4. IS Security review is recorded.
5. Business owner approval is recorded.
6. Technical owner approval is recorded.
7. CAB decision is recorded for changes requiring CAB.
8. Change is scheduled in an approved maintenance window.
9. Implementer records start, execution result and evidence.
10. Independent verification and post-implementation review are completed.
11. Change is closed, failed or sent to recovery/escalation.

The current reference API persists ordered approval decisions and prevents requester/implementer self-approval. Production authorization must additionally map each approval stage to a bank-approved Keycloak role/group and enforce it server-side before go-live.
