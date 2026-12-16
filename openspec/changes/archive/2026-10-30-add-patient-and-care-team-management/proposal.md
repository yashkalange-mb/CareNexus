# Proposal

## Why

Once patients are onboarded, staff need a scoped patient directory and profiles, and the organization needs explicit
care-team relationships, because those relationships are what authorize clinicians to see a patient's clinical data.

## What Changes

- Server-side paginated, searchable, filterable patient directory scoped by role: coordinators see their
  organization's patients; clinicians see only patients they are assigned to.
- Patient profiles combining the application record, demographics from the FHIR Patient (or the pending onboarding
  submission before synchronisation, clearly labelled), onboarding status, care team, consent summary and activity.
- Patient self-service for explicitly editable fields (phone, preferred language, communication preference).
- Care-team assignments with responsibilities, history, actor and reason; ending assignments; listing a member's
  patients; synchronisation to a FHIR `CareTeam` (with `Practitioner` participants) through the outbox.
- Staff directory for choosing assignable clinicians/coordinators.
- Audit events for profile access, profile changes and assignment changes.

Out of scope: patient merging, record deletion, cross-organization sharing.

## Capabilities

### New Capabilities
- `patient-management`: directory, profiles, self-service updates and activity history.
- `care-team-management`: assignments, history, member patient lists and FHIR CareTeam projection.

### Modified Capabilities

## Impact

New `patients` and `care-team` API endpoints, FHIR `CareTeam`/`Practitioner` services and outbox handler; web pages
for patient directory/profile (coordinator, clinician), patient profile and care team (patient).
