# patient-management Specification

## Purpose
Gives authorized staff a scoped view of the patients they serve and gives patients controlled access to their own
record, without exposing records outside each user's organization, role and care relationships.

## Requirements

### Requirement: Scoped patient directory
`GET /api/v1/patients` SHALL return a server-side paginated page (max 100 per page) of patients in the requested
organization, supporting search by name or email, filters by patient status and onboarding status, and sorting by
name or last update. Coordinators SHALL see all patients of their organization; clinicians only patients with an
active assignment to them.

#### Scenario: Clinician sees only assigned patients
- **WHEN** a clinician lists patients of their organization
- **THEN** only patients with an active care-team assignment to that clinician are returned and `total` counts only those

#### Scenario: Patient or administrator lists patients
- **WHEN** a patient or a user whose only role is ADMIN requests the directory
- **THEN** the API responds 403 `FORBIDDEN`

### Requirement: Patient profile
`GET /api/v1/patients/:id` SHALL return the profile for authorized callers: the patient themself, coordinators of
the organization, and assigned clinicians. Demographics SHALL come from the FHIR Patient when synchronised, or from
the pending onboarding submission labelled `source: onboarding` before that. Each successful read SHALL be audited.

#### Scenario: Patient reads another patient
- **WHEN** patient A requests patient B's profile in the same organization
- **THEN** the API responds 403 `FORBIDDEN`

#### Scenario: Unassigned clinician
- **WHEN** a clinician without an assignment requests a patient's profile
- **THEN** the API responds 403 `FORBIDDEN` and an `authorization.denied` audit event is recorded

#### Scenario: Other organization
- **WHEN** a coordinator requests a patient of another organization
- **THEN** the API responds 404 `NOT_FOUND`

#### Scenario: FHIR unavailable
- **WHEN** the FHIR integration is disabled or failing while a synchronised patient's profile is requested
- **THEN** the profile is returned with `demographics: null` and an integration status explaining why, without failing the request

### Requirement: Patient self-service updates
Patients SHALL update only phone, preferred language and communication preference through `PATCH /api/v1/patients/me`.
Phone and language changes SHALL update the FHIR Patient with optimistic concurrency. Other fields SHALL be rejected.

#### Scenario: Patient attempts to change protected fields
- **WHEN** a patient submits `organizationId`, `status` or `birthDate` in a self-service update
- **THEN** the API responds 400 `VALIDATION_FAILED` and nothing changes

### Requirement: Patient activity history
Coordinators and assigned clinicians SHALL be able to list audit events concerning a patient (action, outcome,
actor role, time) without clinical content.

#### Scenario: Activity listing
- **WHEN** an assigned clinician requests a patient's activity
- **THEN** recent events such as onboarding transitions and care-team changes are returned, newest first
