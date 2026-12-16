# Tasks

## 1. Data and FHIR

- [x] 1.1 Migration for care_plan_records and care_plan_items; verify run/revert
- [x] 1.2 FHIR CarePlan/Goal/Task service with status mapping and If-Match updates; verify unit tests with MockClient

## 2. Care plans

- [x] 2.1 Status transition tables for plans, goals and tasks; verify unit tests for allowed and forbidden transitions
- [x] 2.2 Care plan create/read/list/edit/lifecycle endpoints with authorization and audit; verify e2e (MockClient) including patient isolation, coordinator 403, disabled-mode 503
- [x] 2.3 Goals and tasks endpoints, patient task completion rules, my tasks; verify e2e owner/plan-status rules

## 3. Web

- [x] 3.1 Clinician care plan pages (list, create, detail with goals/tasks/lifecycle) and patient care plans/goals/tasks pages; verify Vitest tests for creation form and task completion
