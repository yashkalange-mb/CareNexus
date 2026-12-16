# Data Model and Source of Truth

## Ownership rules

| Data | Source of truth | Notes |
|---|---|---|
| Accounts, password hashes, account status, session versions | PostgreSQL (`users`) | Hashes never leave the API |
| Organization membership and roles | PostgreSQL | Roles are per organization |
| Sessions | PostgreSQL (`user_sessions`, connect-pg-simple) | Browser holds only an opaque cookie |
| Invitations, onboarding state & history, identity reviews | PostgreSQL | Tokens stored as HMACs |
| Demographics **during onboarding** | PostgreSQL `onboarding_cases.draft` | Temporary; cleared once the FHIR Patient is created |
| Demographics **after activation** | Medplum `Patient` | Read live for profiles; edited with `If-Match` |
| Patient display name / contact email | PostgreSQL `patient_profiles` (projection) | Documented projection for directory search, invitations, notifications |
| Care-team relationships | PostgreSQL `care_team_assignments` | **Authorization source**; FHIR `CareTeam` is a projection |
| Care plans, goals, tasks (content) | Medplum `CarePlan` / `Goal` / `Task` | PostgreSQL keeps ids, versions and a status projection only |
| Consent documents, versions, decisions (history) | PostgreSQL (append-only) | FHIR `Consent` reflects the current state per document |
| Notifications and delivery attempts | PostgreSQL | No recipients or message bodies in attempts |
| Audit events | PostgreSQL (append-only trigger) | Identifiers only |
| Remote operation status | PostgreSQL `outbox_events`, `integration_operations`, `fhir_resource_links` | No payloads |

### Projection freshness

- `patient_profiles.display_name/contact_email` are written by CareNexus at invitation and submission; CareNexus is
  the only writer of those fields, so they cannot drift unless the FHIR Patient name is changed elsewhere (then the
  profile page shows the FHIR value; the directory shows the projection until the next CareNexus write).
- `care_plan_records.status` / `care_plan_items.status` are refreshed on every CareNexus write and reconciled on every
  read of the FHIR resource (FHIR wins).

## Entity relationships

```mermaid
erDiagram
  organizations ||--o{ organization_memberships : has
  users ||--o{ organization_memberships : holds
  users ||--o{ email_verification_challenges : verifies
  users ||--o{ password_reset_tokens : resets
  organizations ||--o{ patient_profiles : owns
  users |o--o| patient_profiles : "is (after acceptance)"
  patient_profiles ||--o{ patient_invitations : "invited via"
  patient_profiles ||--|| onboarding_cases : onboards
  onboarding_cases ||--o{ onboarding_transitions : history
  onboarding_cases ||--o{ identity_reviews : reviewed
  patient_profiles ||--o{ care_team_assignments : "cared for by"
  users ||--o{ care_team_assignments : member
  organizations ||--o{ consent_documents : publishes
  consent_documents ||--o{ consent_document_versions : versions
  patient_profiles ||--o{ consent_decisions : decides
  consent_document_versions ||--o{ consent_decisions : "decided on"
  patient_profiles ||--o{ care_plan_records : "plans (refs)"
  care_plan_records ||--o{ care_plan_items : "goals/tasks (refs)"
  users ||--o{ notifications : receives
  notifications ||--o{ notification_delivery_attempts : attempts
  organizations ||--o{ fhir_resource_links : maps
  outbox_events ||--o{ integration_operations : performs
```

`audit_events` deliberately has no foreign keys (history must survive account lifecycle changes).

## Migrations

| Migration | Adds |
|---|---|
| `1761800000000-Foundation` | `organizations` |
| `1761800100000-IdentityAndAccess` | users, memberships, sessions, OTP challenges, reset tokens, audit events (+ append-only trigger) |
| `1761800200000-IntegrationOutbox` | outbox, integration operations, FHIR resource links |
| `1761800300000-PatientOnboardingConsent` | patient profiles, invitations, onboarding cases/transitions, identity reviews, consent documents/versions/decisions (+ immutability triggers) |
| `1761800400000-CareTeam` | care-team assignments |
| `1761800500000-CarePlans` | care plan / item references |
| `1761800600000-Notifications` | notifications, delivery attempts |

`synchronize` is always `false`. `npm run migration:verify -w apps/api` applies, fully reverts and re-applies all
migrations on a disposable database (also run in CI).

## Indexes (selection)

Organization-scoped lookups (`(organization_id, status)`, `(organization_id, created_at DESC)`), unique normalised
email, partial unique indexes for active memberships, active care-team assignments and the single published consent
version, partial index for due outbox events, and status/time indexes for audit, notifications and integration logs.
