# care-plans-goals Specification

## Purpose
Lets assigned clinicians build and manage patient-specific care plans and goals as FHIR resources, and lets patients
see their own plans, with server-validated lifecycle transitions.

## Requirements

### Requirement: Create care plans
A clinician with an active assignment to an active patient SHALL create a care plan (title, description, optional
period) for that patient. It SHALL be stored as a FHIR `CarePlan` with `status: draft`, `intent: plan`, the patient
as subject and the clinician as author, and referenced locally.

#### Scenario: Assigned clinician creates a plan
- **WHEN** an assigned clinician creates a care plan with a title
- **THEN** the API responds 201 with the plan in `DRAFT`, a FHIR CarePlan exists and a `carePlan.created` audit event is recorded

#### Scenario: Unassigned clinician or coordinator
- **WHEN** an unassigned clinician or a coordinator tries to create a care plan for the patient
- **THEN** the API responds 403 `FORBIDDEN`

#### Scenario: Integration disabled
- **WHEN** a care plan is created while the FHIR integration is disabled
- **THEN** the API responds 503 `INTEGRATION_DISABLED` and no local reference is left behind

### Requirement: Care plan lifecycle
Status changes SHALL be limited to DRAFT→ACTIVE, ACTIVE→ON_HOLD, ON_HOLD→ACTIVE, ACTIVE→COMPLETED, ACTIVE→REVOKED,
ON_HOLD→REVOKED and DRAFT→REVOKED, mapped to FHIR `draft`, `active`, `on-hold`, `completed`, `revoked`. Each change
SHALL use optimistic concurrency and be audited.

#### Scenario: Invalid transition
- **WHEN** a clinician tries to complete a DRAFT plan
- **THEN** the API responds 409 `INVALID_STATE_TRANSITION`

#### Scenario: Stale version
- **WHEN** the FHIR CarePlan changed since CareNexus last saw it
- **THEN** the API responds 409 `CONFLICT` and nothing is overwritten

### Requirement: Edit care plans
Assigned clinicians SHALL edit title, description and period of plans that are not COMPLETED or REVOKED.

#### Scenario: Edit a completed plan
- **WHEN** a clinician edits a COMPLETED plan
- **THEN** the API responds 409 `INVALID_STATE_TRANSITION`

### Requirement: Goals
Assigned clinicians SHALL add goals (description, optional target date, priority) to non-closed plans and update
their lifecycle status (active, on-hold, completed, cancelled). Goals SHALL be FHIR `Goal` resources referenced from
the CarePlan.

#### Scenario: Add a goal
- **WHEN** a clinician adds a goal to an active plan
- **THEN** a FHIR Goal exists, the CarePlan references it and the goal appears in the plan view

### Requirement: View care plans
Patients SHALL see their own plans except drafts; assigned clinicians SHALL see all plans of their patients.
Coordinators and administrators SHALL NOT see care plan content. Plan views SHALL include goals, tasks and progress
(completed / total tasks).

#### Scenario: Patient A views Patient B's plan
- **WHEN** patient A requests a care plan of patient B
- **THEN** the API responds 403 `FORBIDDEN`

#### Scenario: Patient cannot see drafts
- **WHEN** a patient lists their care plans
- **THEN** DRAFT plans are not included

### Requirement: Treatment consent required for clinical writes
Creating or changing care plans, goals and tasks by clinicians SHALL require the patient's current acceptance of the
organization's published TREATMENT consent document. Without it the API SHALL respond 409 `CONSENT_REQUIRED` and
record a denied audit event; reading existing plans remains possible for continuity of care.

#### Scenario: Consent withdrawn
- **WHEN** a clinician adds a task to a plan of a patient who withdrew TREATMENT consent
- **THEN** the API responds 409 `CONSENT_REQUIRED` and no FHIR resource is changed

#### Scenario: Patient task completion
- **WHEN** a patient completes their own task after withdrawing TREATMENT consent
- **THEN** the request is not blocked by the consent policy
