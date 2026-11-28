# BITSCOM Enterprise Deployment Starter

Bank IT & Cybersecurity Operations Management platform starter. Includes a modern React dashboard and Spring Boot REST backend for Change, Risk, Incident, Patch, Security Ticket and Asset records.

> This is a runnable foundation, not a certified banking production system. Before production: integrate bank SSO/Keycloak, enforce SoD and workflow approvals, complete security testing, configure HA/DR, SIEM and evidence retention, and validate regulatory requirements.

## Stack
- React + TypeScript + Vite
- Java 21 + Spring Boot 3.4
- PostgreSQL + Flyway
- Spring Security OAuth2 Resource Server (Keycloak JWT in production)
- Native Linux/systemd + Nginx (no Docker)

## Development
1. Install Java 21, Maven 3.9+, Node 20+, PostgreSQL 15+.
2. Create database and user using `database/dev-init.sql`.
3. Copy `backend/.env.example` to `/etc/bitscom/bitscom.env` and set values, or export the variables.
4. Backend: `cd backend && mvn spring-boot:run -Dspring-boot.run.profiles=dev`
5. Frontend: `cd frontend && npm install && npm run dev`
6. Open http://localhost:5173. API: http://localhost:8080/api/v1.

The dev profile permits API access for local development only. Production profile requires a valid JWT from the configured issuer. Frontend Keycloak OIDC is enabled by setting `VITE_KEYCLOAK_URL`, `VITE_KEYCLOAK_REALM` and `VITE_KEYCLOAK_CLIENT_ID` at frontend build time; register the frontend as a public PKCE client and configure exact redirect/origin URLs.

## Production native deployment
See `deployment/native-linux/README.md`. Use a supported enterprise Linux release, deploy frontend static assets to `/opt/bitscom/current/frontend`, backend JAR to `/opt/bitscom/current/bitscom-backend.jar`, configure `/etc/bitscom/bitscom.env`, then enable the systemd unit and Nginx configuration.

## API
- `GET /api/v1/dashboard/summary`
- `GET /api/v1/records?type=CHANGE&page=0&size=20&search=`
- `POST /api/v1/records`
- `GET /api/v1/records/{id}`
- `PUT /api/v1/records/{id}`
- `DELETE /api/v1/records/{id}` (soft close/archive)
- `GET /actuator/health`

Record types: CHANGE, RISK, INCIDENT, PATCH, TICKET, ASSET.

## Phase 01–06 implementation increment
This increment adds the initial enterprise foundation schemas (departments, users, roles, permissions, business services, configuration items, CI relationships, workflow definitions/instances, SLA policies, evidence metadata and notification outbox) and a dedicated Change Management API.

Change API documentation: `documentation/workflows/phase-06-change-management-api.md`.

Change API endpoints are under `/api/v1/changes`. The frontend API client is `frontend/src/changeApi.ts`; the existing dashboard still uses the starter generic-record screens and has not yet been replaced with the complete guided Change workspace.

**Not production-approved yet:** stage-specific Keycloak authorization, CAB quorum/routing configuration, full rollback/emergency lifecycle, attachment storage and malware scanning, SLA/notification workers, frontend change wizard/CAB inbox/calendar, automated test coverage, HA/DR validation and independent security assessment remain required. Do not deploy this increment for production change approvals until those controls are implemented and tested.

## Role-aware dashboard update

The frontend now provides two dashboard experiences:

- **Administrator dashboard:** enterprise security command center, workload by domain, attention queue, change governance metrics, control checkpoints and recent operational activity.
- **End-user dashboard:** personal workspace, request/approval indicators, request list preview, quick actions and change-process guidance.

The Admin / End user selector is currently a **UI preview switch only**. It is not an authorization boundary. In production, derive the user's role and permissions from verified Keycloak token claims and enforce access on every backend endpoint. Do not rely on frontend navigation or hidden controls for security. Personal request filtering must also be implemented server-side using the authenticated user's identity; the current user dashboard uses a clearly labelled preview of the currently loaded records until that ownership API is available.
