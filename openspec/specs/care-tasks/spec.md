# care-tasks Specification

## Purpose
Turns care plans into actionable work: tasks owned by the patient or the care team, with due dates, priorities and
validated status transitions, so patients can complete what is asked of them and clinicians can track progress.

## Requirements

### Requirement: Create tasks
Assigned clinicians SHALL add tasks (description, priority, optional due date, owner PATIENT or CARE_TEAM) to
non-closed plans. Tasks SHALL be FHIR `Task` resources with `intent: plan`, `for` the patient, `basedOn` the
CarePlan, and an owner reference.

#### Scenario: Add a patient task
- **WHEN** a clinician adds a task owned by the patient to an active plan
- **THEN** the task is `REQUESTED`, linked to the plan, and visible in the patient's task list

### Requirement: Task status transitions
Task status SHALL change only REQUESTED→IN_PROGRESS, REQUESTED→COMPLETED, IN_PROGRESS→COMPLETED and
REQUESTED/IN_PROGRESS→CANCELLED (FHIR `requested`, `in-progress`, `completed`, `cancelled`), with optimistic
concurrency and audit.

#### Scenario: Reopen a completed task
- **WHEN** anyone tries to move a COMPLETED task back to IN_PROGRESS
- **THEN** the API responds 409 `INVALID_STATE_TRANSITION`

### Requirement: Patient task completion
Patients SHALL start or complete only tasks they own on their own ACTIVE plans; they SHALL NOT cancel tasks or edit
task content. Clinicians SHALL perform any valid transition on their patients' tasks.

#### Scenario: Patient A completes Patient B's task
- **WHEN** patient A tries to complete a task of patient B
- **THEN** the API responds 403 `FORBIDDEN`

#### Scenario: Patient completes a care-team task
- **WHEN** a patient tries to complete a task owned by the care team
- **THEN** the API responds 403 `FORBIDDEN`

#### Scenario: Task on a plan on hold
- **WHEN** a patient tries to complete their task while the plan is ON_HOLD
- **THEN** the API responds 409 `INVALID_STATE_TRANSITION`

### Requirement: My tasks
`GET /api/v1/tasks/me` SHALL return the signed-in patient's tasks on active plans with status, priority, due date
and plan title, ordered by due date.

#### Scenario: Patient task list
- **WHEN** a patient with two open tasks requests their tasks
- **THEN** both are returned with their plan titles, soonest due first
