# care-team-management Specification

## Purpose
Makes the relationship between a patient and the staff caring for them explicit, auditable and authoritative for
access decisions, and publishes it to FHIR as a CareTeam.

## Requirements

### Requirement: Assign care-team members
Coordinators and administrators of the patient's organization SHALL assign a clinician (responsibility
`PRIMARY_CLINICIAN` or `CLINICIAN`) or a coordinator (`CARE_COORDINATOR`) with a reason. The member SHALL hold an
active membership with the matching role in the same organization, and a member SHALL have at most one active
assignment per patient.

#### Scenario: Valid assignment
- **WHEN** a coordinator assigns a clinician of the same organization with a reason
- **THEN** the assignment is created with actor and start time, a `careTeam.assigned` audit event is recorded and a CareTeam synchronisation is queued

#### Scenario: Clinician self-assignment
- **WHEN** a clinician tries to assign themself to a patient
- **THEN** the API responds 403 `FORBIDDEN`

#### Scenario: Member from another organization or wrong role
- **WHEN** the selected user is not an active clinician (or coordinator) of the patient's organization
- **THEN** the API responds 400 `VALIDATION_FAILED` and nothing is created

### Requirement: End assignments with history
Ending an assignment SHALL record end time, actor and reason, keep the record in history, revoke the member's
access derived from it immediately and queue CareTeam synchronisation.

#### Scenario: Access removed
- **WHEN** a clinician's assignment is ended
- **THEN** that clinician's next request for the patient's profile responds 403 `FORBIDDEN`

### Requirement: List care team and assigned patients
Authorized users SHALL list a patient's active team and assignment history; staff SHALL list the patients actively
assigned to them via `GET /api/v1/care-team/me/patients`.

#### Scenario: Patient views own team
- **WHEN** a patient requests their care team
- **THEN** active members with name and responsibility are returned

### Requirement: FHIR CareTeam projection
The active team SHALL be published as a FHIR `CareTeam` for the patient with `Practitioner` participants identified
by CareNexus identifiers. The FHIR CareTeam SHALL NOT be used as the authorization source.

#### Scenario: Patient not yet synchronised
- **WHEN** CareTeam synchronisation runs before the patient's FHIR Patient exists
- **THEN** the outbox event is retried later rather than creating a CareTeam without a subject
