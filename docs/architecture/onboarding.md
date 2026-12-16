# Patient Onboarding

```mermaid
stateDiagram-v2
  [*] --> INVITED: staff invites (token emailed)
  INVITED --> EMAIL_PENDING: patient accepts invitation
  EMAIL_PENDING --> EMAIL_VERIFIED: OTP verified (system)
  EMAIL_VERIFIED --> INFORMATION_PENDING: (system)
  INFORMATION_PENDING --> IDENTITY_REVIEW_PENDING: patient submits complete information
  IDENTITY_REVIEW_PENDING --> INFORMATION_PENDING: coordinator requests corrections
  IDENTITY_REVIEW_PENDING --> CONSENT_PENDING: coordinator approves review
  IDENTITY_REVIEW_PENDING --> REJECTED: coordinator rejects
  CONSENT_PENDING --> READY_FOR_ACTIVATION: all required consents accepted (system)
  READY_FOR_ACTIVATION --> CONSENT_PENDING: new material version / decline (system)
  READY_FOR_ACTIVATION --> ACTIVE: coordinator or admin activates
  INVITED --> CANCELLED: staff
  INFORMATION_PENDING --> CANCELLED: staff
  CONSENT_PENDING --> CANCELLED: staff
  ACTIVE --> [*]
  REJECTED --> [*]
  CANCELLED --> [*]
```

(Cancellation by staff is allowed from every non-terminal state; only a few arrows are drawn.)

- `onboarding-state-machine.ts` lists every transition and **who** may cause it (PATIENT, STAFF, SYSTEM).
  `OnboardingService.transition()` is the only writer of `onboarding_cases.status`; it locks the row, validates,
  records `onboarding_transitions` and an audit event. Clients cannot submit a status (unknown-field rejection).
- Invitation tokens: 256-bit, HMAC stored, 72 h, single use, superseded on resend, sent only in request bodies.
- Information collected: given/family name, birth date, optional administrative gender, mobile phone, preferred
  language, communication preference — nothing else (data minimisation).
- Identity review is a **staff** review recorded in `identity_reviews` (reviewer, decision, reason). Email
  verification is never presented as identity verification.
- Activation re-checks: state, latest review APPROVED, required consents accepted. It sets the profile ACTIVE,
  creates a `Patient` resource link (PENDING) and enqueues `fhir.patient.ensure`.
