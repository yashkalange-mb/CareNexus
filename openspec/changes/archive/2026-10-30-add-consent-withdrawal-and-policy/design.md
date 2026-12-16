# Design

## Context

Consent documents, versions (immutable when published, DB trigger) and append-only decisions exist from onboarding.
`documentConsentStatus()` already derives ACCEPTED / DECLINED / WITHDRAWN / NOT_DECIDED / RECONSENT_REQUIRED.

## Goals / Non-Goals

**Goals:** explicit, testable consent policy; full history; FHIR representation.
**Non-Goals:** determining legal basis for processing (needs legal review per jurisdiction).

## Decisions

- **Policy map** (`consent/consent-policy.ts`):
  | Operation | Required document | Rationale |
  |---|---|---|
  | `clinical.write` (clinician care plan/goal/task writes) | TREATMENT | care coordination is treatment |
  | `communications.optional` (task reminder emails) | COMMUNICATIONS | optional messages |
  Everything else (profile, onboarding, consent management, care-team assignment, account security, reading existing
  plans) is not consent-gated. If the organization has no published document of the required type the result is
  `NOT_APPLICABLE` (allowed) — an organizational policy assumption to confirm with compliance.
- `ConsentPolicyService.evaluate()` returns `{allowed, reason}`; `require()` throws 409 `CONSENT_REQUIRED` and audits
  `consent.policy_denied` with the reason (e.g. `TREATMENT:WITHDRAWN`).
- **Publication**: in one transaction — lock document, retire current PUBLISHED, publish draft (hash recomputed
  server-side from content), audit, emit `consentDocumentPublished` (onboarding re-evaluates waiting cases).
- **Withdrawal**: allowed when the latest decision is ACCEPTED; appends WITHDRAWN with `supersedes_decision_id`.
- **FHIR Consent**: one Consent per (patient, document), identifier `sid/consent|<profileId>:<documentId>`, upserted to
  reflect the current state: ACCEPTED → `active` + `provision.type: permit`; DECLINED → `rejected`; WITHDRAWN →
  `inactive`. `scope` = consentscope `treatment` (TREATMENT) or `patient-privacy` (others); `category` LOINC
  `59284-0`; `policy[0].uri` = `urn:carenexus:consent-document:<documentId>:v<version>`. Version history lives in
  PostgreSQL decisions and FHIR resource history. Requires the FHIR Patient (`dependency_pending` otherwise).

## Risks / Trade-offs

- [NOT_APPLICABLE when no document is published] → visible in docs; admins should publish TREATMENT documents.
- [Reads not consent-gated] → deliberate for continuity of care; flagged for legal review.
