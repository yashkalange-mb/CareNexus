# Tasks

## 1. Patients

- [x] 1.1 Directory with role scoping, search, filters, sorting, pagination; verify e2e clinician scoping and 403 for patient/admin
- [x] 1.2 Profile read with FHIR/onboarding demographics, access audit and isolation; verify e2e patient A/B, unassigned clinician, other org 404
- [x] 1.3 Self-service update (phone, language, communication preference) with FHIR versioned update; verify e2e protected-field rejection and MockClient update
- [x] 1.4 Patient activity listing; verify e2e

## 2. Care team

- [x] 2.1 Assign/end/list/me endpoints with validation and audit; verify e2e self-assignment 403, wrong-org 400, access removal after end
- [x] 2.2 Staff directory endpoint; verify e2e
- [x] 2.3 FHIR Practitioner/CareTeam services and outbox handler; verify e2e with MockClient and dependency_pending retry

## 3. Web

- [x] 3.1 Patient directory and profile pages (coordinator, clinician), care-team management UI, patient profile/care team pages; verify Vitest tests for directory states
