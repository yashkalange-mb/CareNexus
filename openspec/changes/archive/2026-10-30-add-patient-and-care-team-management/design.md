# Design

## Context

`care_team_assignments` already exists (created with onboarding because access checks depend on it).
`PatientAccessService` loads organization, patient user and active care-team ids for every patient-scoped decision.

## Goals / Non-Goals

**Goals:** role-scoped queries done in SQL (no post-filtering of pages), no N+1, FHIR projection of the team.
**Non-Goals:** team-based (group) assignments, scheduling.

## Decisions

- **Directory query**: single SQL over `patient_profiles` ⨝ `onboarding_cases`, with an `EXISTS` on active
  assignments for clinicians; care-team members for the returned page fetched in one additional query.
  Search uses `ILIKE` on the documented projection (`display_name`, `contact_email`) with escaped wildcards.
- **Profile demographics**: if the `Patient` link is SYNCED, read the FHIR Patient (`source: fhir`); else if the
  onboarding draft exists, return it (`source: onboarding`); FHIR failures yield `demographics: null` plus
  `integration: { status, errorClass }` so the rest of the profile still renders.
- **Self-service writes**: phone/language → `FhirPatientService.update` with the stored version (If-Match); the new
  version is saved on the link. `communicationPreference` → PostgreSQL (application-owned). Writes are synchronous so
  the patient sees the real outcome.
- **Access audit**: `patient.viewed` audit event on every profile read (actor, organization, patient id).
- **Assignments**: validation of member role via `organization_memberships`; uniqueness via the partial unique index.
  Changes enqueue `fhir.careteam.sync` keyed by patient (idempotency key reused, so bursts coalesce).
- **FHIR CareTeam**: `Practitioner` per staff user (identifier `sid/practitioner|<userId>`, name only) ensured
  idempotently; `CareTeam` (identifier `sid/care-team|<patientProfileId>`, `status: active`,
  `subject: Patient/<id>`, `participant[].member: Practitioner`, `participant[].role.text`) upserted by
  search → update/create. If the patient's FHIR Patient does not exist yet the handler throws a retryable
  `dependency_pending` error.

## Risks / Trade-offs

- [Clinician email visible to coordinators/admins] → staff contact data is administrative, not PHI.
- [FHIR CareTeam may lag local assignments] → authorization never consults it; lag is visible in integration health.
