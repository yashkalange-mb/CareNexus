# Design

## Context

Builds on identity (accounts, memberships, sessions), authorization policies and the outbox/FHIR Patient service.

## Goals / Non-Goals

**Goals:** a single server-side state machine; minimal data collection; clear source of truth for demographics.
**Non-Goals:** automated identity proofing, document upload, address collection (not needed by POC workflows).

## Decisions

### Data ownership
- `patient_profiles` (PostgreSQL) is the application record: organization, linked user, status, communication
  preference, and a **documented projection** (`display_name`, `contact_email`) used for directory search, invitations
  and notifications. It is refreshed whenever CareNexus writes the underlying data.
- Demographics collected during onboarding are held in `onboarding_cases.draft` (JSONB) only until the FHIR Patient
  is created after activation; the outbox handler then clears the draft. From then on the FHIR Patient is the source of
  truth for demographics. If the integration is disabled the draft remains and the profile shows "FHIR sync pending /
  failed" — nothing is presented as synchronised.

### State machine
`onboarding-state-machine.ts` holds a table `from → { to, by: 'PATIENT' | 'STAFF' | 'SYSTEM' }`. `OnboardingService`
is the only writer of `onboarding_cases.status`; every change runs in a transaction that locks the case row
(`SELECT … FOR UPDATE`), validates the transition, writes `onboarding_transitions` and an audit event.
`EMAIL_PENDING → EMAIL_VERIFIED → INFORMATION_PENDING` are SYSTEM transitions fired by the email-verified domain
event; `CONSENT_PENDING ⇄ READY_FOR_ACTIVATION` are SYSTEM transitions re-evaluated after each consent decision and
each publication.

### Invitations
- Token: 32 random bytes, HMAC stored, 72 h TTL, single use (conditional `UPDATE … WHERE accepted_at IS NULL`), resend
  supersedes the previous token. The link carries the token in the URL fragment; the SPA posts it in a body to
  `POST /invitations/inspect` and `POST /invitations/accept` (deviation from `/invitations/:token/accept` so tokens
  never appear in URLs or access logs).
- Invitation emails cannot go through the outbox (the token is never persisted); delivery outcome is stored on the
  invitation and staff can resend.

### Domain events
A tiny in-process `DomainEvents` hub lets the identity module announce `emailVerified(userId, em)` inside its
transaction without depending on onboarding (avoids a module cycle).

### Consent core
`consent_document_versions` has a trigger that forbids changing `content`, `content_hash`, `version` or
`policy_version` once `status = 'PUBLISHED'`, and a partial unique index allowing one PUBLISHED version per document.
`consent_decisions` is append-only (trigger). Decisions are accepted only while the patient's case is in
`CONSENT_PENDING`, `READY_FOR_ACTIVATION` or `ACTIVE`.

### Access
Policies from `authorization/policies.ts`: invitations (`invitation.*`: ADMIN, COORDINATOR), queue/review
(`onboarding.queue.read`, `onboarding.case.review`: COORDINATOR), activation/cancel (COORDINATOR, ADMIN), patient self
service (`onboarding.case.update`: PATIENT self). Cases of other organizations return 404.

## Risks / Trade-offs

- [Draft demographics live in PostgreSQL until FHIR sync] → bounded lifetime, purged by the sync handler; documented.
- [Invitation email delivery failure] → recorded, visible to staff, resend available.
