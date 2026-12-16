# Proposal

## Why

Coordinated care needs patient-specific plans with goals and actionable tasks, authored by the assigned clinicians
and visible to the patient, stored as interoperable FHIR R4 resources with validated status transitions.

## What Changes

- Care plans (FHIR `CarePlan`) created and edited by assigned clinicians, with lifecycle actions activate, hold,
  resume, complete and revoke mapped to valid FHIR statuses.
- Goals (FHIR `Goal`) and tasks (FHIR `Task`, `basedOn` the CarePlan) with priority, due date and an owner (patient
  or care team).
- Patients view their plans, goals and tasks and may start/complete only tasks assigned to them on active plans.
- Progress indicators, audit events for every change, and honest failure reporting from Medplum.
- Local reference rows (identifiers, versions, status snapshots — no clinical text) for authorization and listing.

Out of scope: care plan templates, recurring tasks, attachments, clinical notes.

## Capabilities

### New Capabilities
- `care-plans-goals`: care plan and goal lifecycle, authorization and FHIR representation.
- `care-tasks`: task creation, ownership, status transitions and patient task completion.

### Modified Capabilities

## Impact

New `care-plans` API module and FHIR CarePlan/Goal/Task services; migration adding `care_plan_records` and
`care_plan_items`; clinician and patient web pages.
