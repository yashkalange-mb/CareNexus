# role-portals Specification

## Purpose
Gives each role a home screen with operational information computed from data that role is authorized to see.

## Requirements

### Requirement: Clinician dashboard
Clinicians SHALL see counts of assigned patients, their care plans by status, open patient and care-team tasks on
those plans, and assigned active patients without an active plan — limited to their assignments.

#### Scenario: Scoped counts
- **WHEN** a clinician with two assigned patients loads the dashboard
- **THEN** `assignedPatients` is 2 regardless of other patients in the organization

### Requirement: Coordinator dashboard
Coordinators SHALL see onboarding counts by queue filter, invitations with failed email delivery, active patients
without a care team, and recent coordination activity in their organization.

#### Scenario: Patient requests a staff dashboard
- **WHEN** a patient requests the coordinator dashboard
- **THEN** the API responds 403 `FORBIDDEN`

### Requirement: Scoped activity feed
Coordinators SHALL see recent onboarding, invitation, care-team and consent activity of their organization;
clinicians SHALL see care plan, task and care-team activity for their assigned patients only.

#### Scenario: Clinician activity scope
- **WHEN** a clinician loads the activity feed
- **THEN** only events about patients actively assigned to them are returned
