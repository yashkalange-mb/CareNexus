# Design

## Context

Clinical content lives in Medplum. `@medplum/mock`'s MockClient supports create/read/update with `If-Match` but not
search for these resource types, and real Medplum search would require extra round trips for authorization anyway.

## Goals / Non-Goals

**Goals:** FHIR-native representation; local authorization without trusting FHIR; no duplicated clinical text.
**Non-Goals:** offline editing, bulk operations.

## Decisions

- **Local references**: `care_plan_records(id, organization_id, patient_profile_id, fhir_id, version_id, status,
  created_by_user_id)` and `care_plan_items(id, care_plan_id, kind GOAL|TASK, fhir_id, version_id, status,
  task_owner)`. `status` is a documented projection of the FHIR status, refreshed on every CareNexus write, used for
  filtering (e.g. hiding drafts from patients) and dashboard counts. Titles, descriptions, due dates and priorities
  are read from FHIR only.
- **Reads**: resources are read by id (`readResource`) in parallel for a page (≤ 50 plans/items); no search
  dependency. The FHIR resource is authoritative; if its status differs from the snapshot, the snapshot is updated.
- **Writes**: synchronous so the clinician sees the real outcome. Create: insert local reference (status DRAFT/
  REQUESTED, `fhir_id` null) → `createResourceIfNoneExist` with CareNexus identifier → store id/version. On failure the
  local row is deleted and the translated error returned. A timeout after the server committed can leave an orphan FHIR
  resource identifiable by the CareNexus identifier (documented reconciliation gap). Updates read the current
  resource, verify the stored version, and write with `If-Match`.
- **Mapping**: CarePlan `{DRAFT: draft, ACTIVE: active, ON_HOLD: on-hold, COMPLETED: completed, REVOKED: revoked}`;
  Task `{REQUESTED: requested, IN_PROGRESS: in-progress, COMPLETED: completed, CANCELLED: cancelled}`; Goal
  `lifecycleStatus` `{ACTIVE: active, ON_HOLD: on-hold, COMPLETED: completed, CANCELLED: cancelled}`. Task due date →
  `Task.restriction.period.end`; owner PATIENT → `Task.owner = Patient/<id>`, CARE_TEAM → `CareTeam/<id>` if
  synchronised, else the authoring `Practitioner`. CarePlan references goals in `CarePlan.goal` and tasks in
  `CarePlan.activity[].reference`.
- **Authorization**: `carePlan.read` (PATIENT self, CLINICIAN careTeam), `carePlan.write` (CLINICIAN careTeam),
  `task.complete` (PATIENT self, CLINICIAN careTeam) plus owner/plan-status checks in the service. Coordinators/admins
  have no care plan permissions.
- **Preconditions**: patient profile ACTIVE and FHIR Patient SYNCED; otherwise 409 (or 503 when integration disabled).

## Risks / Trade-offs

- [Parallel reads per page] → bounded page sizes; Medplum batch requests are a future optimisation.
- [Orphan FHIR resource after a timeout] → identifier-based reconciliation documented as future work.
