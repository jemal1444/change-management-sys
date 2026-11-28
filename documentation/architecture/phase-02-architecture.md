# Phase 02 — Architecture baseline

## Logical architecture
- React + TypeScript web client.
- Spring Boot modular monolith with domain packages and versioned REST APIs.
- PostgreSQL as transactional system of record; Flyway for controlled schema evolution.
- Keycloak as OIDC identity provider; federate to bank Active Directory/LDAP.
- Nginx reverse proxy and TLS termination.
- Native Linux systemd services; separate dev, test, UAT and production environments.
- Optional message broker for asynchronous integrations and notification delivery.
- Central log forwarding, metrics, alerting and backup infrastructure.

## Domain boundaries
Identity and access; master data/CMDB; workflow; change; incident; risk; patch; ticket; vulnerability; compliance; audit/evidence; notifications; integrations; reporting.

## Security boundaries
The browser is untrusted. All authorization, validation and state transitions are enforced by the API. Integration credentials are service-specific and least-privileged. Evidence files are stored outside the web root, scanned before use, hashed and access-controlled. Audit events are append-only and forwarded to a separately administered log platform.

## Availability and recovery
Production topology must be sized by bank workload. Use PostgreSQL backup and tested recovery, standby/failover design, monitoring, documented RTO/RPO and periodic DR exercises. Do not treat a single application node or a local backup as high availability.
