# Consent

- **Documents** per organization and type (TREATMENT, PRIVACY_NOTICE, DATA_SHARING, COMMUNICATIONS), flagged as
  required for onboarding or optional.
- **Versions**: DRAFT → PUBLISHED → RETIRED. A database trigger forbids changing content, hash, version, policy
  version or publication time once a version leaves DRAFT; a partial unique index allows one PUBLISHED version per
  document. Publishing recomputes the SHA-256 server-side and retires the previous version in one transaction.
- **Decisions** (`consent_decisions`, append-only trigger): ACCEPTED / DECLINED / WITHDRAWN against a specific
  version, with actor, time, capture method, policy version and `supersedes_decision_id`. Withdrawal is a new row;
  nothing is deleted, the account and records are untouched.
- **Status** per document is derived (`consent-status.ts`): an earlier acceptance stays valid across non-material
  revisions and becomes `RECONSENT_REQUIRED` after a material one.

## Central policy (`consent/consent-policy.ts`)

| Operation | Requires | Enforced in |
|---|---|---|
| `clinical.write` — clinician create/update/transition of care plans, goals, tasks | current TREATMENT acceptance | `CarePlansService` |
| `communications.optional` — optional emails (e.g. "new task") | current COMMUNICATIONS acceptance | notifications (email SKIPPED, in-app still created) |

Not consent-gated: profile access, onboarding, consent management itself, care-team assignment, account security,
reading existing care plans (continuity of care), a patient completing their own task. If an organization has not
published a document of the required type the result is `NOT_APPLICABLE` (allowed).

**Assumptions requiring legal/compliance review:** NOT_APPLICABLE behaviour; reads not being consent-gated;
legal basis for processing per jurisdiction; retention periods for consent records; proxy/guardian consent.

## FHIR

One `Consent` per patient+document (identifier `sid/consent|<profileId>:<documentId>`): `active` (accepted),
`rejected` (declined), `inactive` (withdrawn); `scope` treatment / patient-privacy; LOINC `59284-0` category;
`policy.uri = urn:carenexus:consent-document:<id>:v<n>`. History lives in PostgreSQL decisions and FHIR versions.
