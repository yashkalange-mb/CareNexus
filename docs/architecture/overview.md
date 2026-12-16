# CareNexus Architecture Overview

CareNexus is a **modular monolith**: one NestJS API process, one React single-page application, one PostgreSQL
database, and a Medplum FHIR R4 server (self-hosted locally in Docker, `docker-compose.medplum.yml`). There are no
microservices; module boundaries are NestJS modules
with explicit providers/exports, and cross-module reactions use an in-process domain-event hub instead of imports
that would create cycles.

```mermaid
flowchart TB
  subgraph Browser
    SPA["React SPA (Vite)<br/>patient · clinician · coordinator · admin portals"]
  end
  subgraph API["NestJS API — /api/v1"]
    direction TB
    G["Global guards: SessionAuthGuard → CsrfGuard<br/>Joi validation pipes · exception filter · Pino"]
    Identity["identity (auth, sessions, CSRF)"]
    Authz["authorization (policy table)"]
    Orgs["organizations"]
    Onb["onboarding (invitations, state machine)"]
    Pat["patients (directory, profiles)"]
    CT["care-team"]
    CP["care-plans (CarePlan/Goal/Task)"]
    Con["consent (documents, decisions, policy)"]
    Notif["notifications (in-app + email)"]
    Audit["audit"]
    Out["outbox (worker)"]
    Med["medplum (gateway + FHIR services)"]
    Dash["dashboard / admin"]
  end
  SPA -- "HTTPS JSON · HttpOnly session cookie · X-CSRF-Token" --> API
  API --> PG[("PostgreSQL<br/>identity · workflow · consent · audit · outbox")]
  Med -- "OAuth2 client credentials (server-side only)" --> FHIR[("Medplum FHIR R4<br/>Patient · CarePlan · Goal · Task · CareTeam · Consent · Practitioner")]
  Notif --> SMTP[("SMTP provider")]
  Out --> Med
  Out --> Notif
```

## Module map

| Module | Responsibility | Owns (PostgreSQL) | Talks to |
|---|---|---|---|
| `config` | Joi-validated environment, fail-fast in production | — | — |
| `identity` | Registration, OTP verification, login/logout, sessions, CSRF, password reset/change | `users`, `email_verification_challenges`, `password_reset_tokens`, `user_sessions` | audit, notifications (email) |
| `organizations` | Organizations, memberships, staff directory | `organizations`, `organization_memberships` | authorization |
| `authorization` | Central policy table and decisions | — | audit |
| `audit` | Append-only audit events | `audit_events` | — |
| `patients` | Patient application record, access context, directory, profiles | `patient_profiles` | medplum (Patient) |
| `onboarding` | Invitations, onboarding state machine, identity review, activation | `patient_invitations`, `onboarding_cases`, `onboarding_transitions`, `identity_reviews` | consent, outbox, notifications |
| `care-team` | Assignments (authorization relationships) | `care_team_assignments` | outbox (CareTeam) |
| `care-plans` | CarePlan/Goal/Task lifecycle | `care_plan_records`, `care_plan_items` (references only) | medplum, consent policy, notifications |
| `consent` | Documents/versions, decisions, withdrawal, policy | `consent_documents`, `consent_document_versions`, `consent_decisions` | outbox (Consent), notifications |
| `notifications` | In-app notifications, email providers, delivery attempts | `notifications`, `notification_delivery_attempts` | outbox, SMTP |
| `outbox` | Reliable follow-up operations | `outbox_events` | handlers registered by modules |
| `medplum` | The only Medplum client; FHIR services; integration log | `fhir_resource_links`, `integration_operations` | Medplum |
| `dashboard`, `admin` | Aggregates, administration endpoints | — | — |

## Further reading

- [Data model](data-model.md) — entities, relationships, source of truth per data type
- [Authentication & sessions](authentication.md)
- [Authorization](authorization.md)
- [Onboarding workflow](onboarding.md)
- [Consent](consent.md)
- [FHIR integration, outbox and reconciliation](fhir-integration.md)
- [Audit logging & operational logging](audit-and-logging.md)
- [Security & compliance posture](security.md)

## Specification workflow

Every phase was delivered as an OpenSpec change (proposal → spec deltas → design → tasks → implementation →
validation → archive). Archived changes live in `openspec/changes/archive/`; the current behavioural contract is
`openspec/specs/<capability>/spec.md` (15 capabilities). `npx openspec validate --all --strict` runs in CI.
