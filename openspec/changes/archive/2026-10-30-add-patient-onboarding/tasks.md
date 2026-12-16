# Tasks

## 1. Data model

- [x] 1.1 Migration for patient_profiles, patient_invitations, onboarding_cases, onboarding_transitions, identity_reviews, consent_documents, consent_document_versions, consent_decisions with immutability triggers; verify run/revert and trigger e2e tests

## 2. Onboarding core

- [x] 2.1 State machine table and unit tests for every allowed and forbidden transition
- [x] 2.2 Invitations (create, list, resend, revoke, inspect, accept) with token hashing; verify e2e for expired/reused/revoked tokens and authorization
- [x] 2.3 Email-verified domain event advancing cases; verify e2e invitation → verification → INFORMATION_PENDING
- [x] 2.4 Patient draft save/resume/submit; verify e2e incomplete submission and edit-after-submit rejection
- [x] 2.5 Identity review, activation, cancellation with audit; verify e2e full happy path and out-of-order/unauthorized attempts

## 3. Consent core

- [x] 3.1 Consent documents listing, decisions, own status; verify e2e version-specific decisions, staff denial and READY_FOR_ACTIVATION transition

## 4. FHIR

- [x] 4.1 `fhir.patient.ensure` outbox handler with draft purge; verify unit test with MockClient and e2e disabled-mode FAILED state

## 5. Web

- [x] 5.1 Invitation acceptance page, onboarding wizard with progress and save/resume, coordinator queue/detail/review/activation, invitation management; verify Vitest tests for wizard validation and queue states
