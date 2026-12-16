# patient-onboarding Specification

## Purpose
Brings a patient from invitation to an active CareNexus patient record through an explicit, server-enforced and
auditable workflow that separates email verification from staff identity review.

## Requirements

### Requirement: Staff invite patients
Coordinators and administrators SHALL invite a patient to an organization they belong to by name and email. The
system SHALL create the patient profile and an onboarding case in `INVITED`, store only a hash of a 256-bit
single-use token that expires after 72 hours, email the link and record delivery status and an audit event.

#### Scenario: Coordinator invites a patient
- **WHEN** a coordinator of organization A invites a patient to organization A
- **THEN** the API responds 201 with the invitation (without the token), the case is `INVITED`, an email with the link is sent and an `invitation.created` audit event is recorded

#### Scenario: Unauthorized inviter
- **WHEN** a clinician, a patient, or a coordinator of another organization tries to invite a patient to organization A
- **THEN** the API responds 403 `FORBIDDEN`

### Requirement: Invitation tokens are validated before revealing anything
Invitation inspection and acceptance SHALL accept the token only in the request body and SHALL reveal the
organization name and invited first name only after the token is validated. Expired, revoked, superseded or used
tokens SHALL be rejected with `400 INVITATION_INVALID`.

#### Scenario: Reused token
- **WHEN** an invitation that was already accepted is accepted again
- **THEN** the API responds 400 `INVITATION_INVALID`

#### Scenario: Expired token
- **WHEN** an invitation is accepted after it expired
- **THEN** the API responds 400 `INVITATION_INVALID` and the case remains `INVITED`

### Requirement: Invitation acceptance
Accepting a valid invitation SHALL create a pending account for the invited email (or link the signed-in account
whose email matches), grant the PATIENT membership in the inviting organization only, link the patient profile and
move the case to `EMAIL_PENDING`. Completing email verification SHALL advance the case through `EMAIL_VERIFIED` to
`INFORMATION_PENDING`.

#### Scenario: New account through invitation
- **WHEN** an invited person accepts with a compliant password and verifies the emailed code
- **THEN** the account is active with exactly one PATIENT membership and the case is `INFORMATION_PENDING`

#### Scenario: Signed-in account with a different email
- **WHEN** a signed-in user whose email differs from the invitation tries to accept it
- **THEN** the API responds 403 `FORBIDDEN` and nothing is linked

### Requirement: Explicit onboarding state machine
Case status SHALL change only through the defined transitions, each recorded with from/to state, actor, reason and
time. Clients SHALL NOT be able to set a status directly.

#### Scenario: Status in a patient update
- **WHEN** a patient includes `status` in an onboarding update
- **THEN** the API responds 400 `VALIDATION_FAILED`

#### Scenario: Out-of-order transition
- **WHEN** a coordinator tries to activate a case that is `IDENTITY_REVIEW_PENDING`
- **THEN** the API responds 409 `INVALID_STATE_TRANSITION` and the status is unchanged

### Requirement: Save, resume and submit onboarding information
In `INFORMATION_PENDING` the patient SHALL be able to save partial information (given and family name, birth date,
optional administrative gender, phone, preferred language, communication preference)
and resume later. Submission SHALL require all mandatory fields and move the case to `IDENTITY_REVIEW_PENDING`.

#### Scenario: Incomplete submission
- **WHEN** the patient submits without a birth date
- **THEN** the API responds 400 `VALIDATION_FAILED` listing `birthDate` and the case stays `INFORMATION_PENDING`

#### Scenario: Editing after submission
- **WHEN** the patient tries to change information while the case is `IDENTITY_REVIEW_PENDING`
- **THEN** the API responds 409 `INVALID_STATE_TRANSITION`

### Requirement: Staff identity review
Coordinators of the case's organization SHALL approve the review (→ `CONSENT_PENDING`), request corrections with a
reason (→ `INFORMATION_PENDING`) or reject with a reason (→ `REJECTED`). Each decision SHALL be stored with reviewer
and reason, audited, and communicated to the patient by a notification without clinical detail. Email verification
SHALL NOT be presented as identity verification.

#### Scenario: Corrections requested
- **WHEN** a coordinator requests corrections with a reason
- **THEN** the case returns to `INFORMATION_PENDING`, the patient sees the reason and can edit and resubmit

#### Scenario: Clinician attempts review
- **WHEN** a clinician tries to approve an identity review
- **THEN** the API responds 403 `FORBIDDEN`

### Requirement: Consent prerequisite
In `CONSENT_PENDING` the case SHALL move to `READY_FOR_ACTIVATION` automatically once the patient has accepted the
current published version of every document marked required for onboarding in the organization.

#### Scenario: All required documents accepted
- **WHEN** the patient accepts the last outstanding required document version
- **THEN** the case becomes `READY_FOR_ACTIVATION`

### Requirement: Activation
Only coordinators or administrators of the organization SHALL activate a case, only from `READY_FOR_ACTIVATION`, and
only when the identity review is approved and required consents are still accepted for current versions.
Activation SHALL mark the patient active and enqueue creation of the FHIR Patient.

#### Scenario: Successful activation
- **WHEN** a coordinator activates a ready case
- **THEN** the case and patient profile are `ACTIVE`, a `fhir.patient.ensure` outbox event exists and an `onboarding.activated` audit event is recorded

#### Scenario: Patient tries to activate themself
- **WHEN** a patient calls the activation endpoint for their own case
- **THEN** the API responds 403 `FORBIDDEN`

### Requirement: Cancellation
Coordinators or administrators SHALL be able to cancel any non-terminal case with a reason; cancelled and rejected
cases SHALL accept no further transitions.

#### Scenario: Transition from a terminal state
- **WHEN** a coordinator tries to approve the review of a cancelled case
- **THEN** the API responds 409 `INVALID_STATE_TRANSITION`

### Requirement: Onboarding queue
Coordinators SHALL list cases of their organizations with server-side pagination, name/email search and filters
(awaiting patient, awaiting review, consent pending, ready for activation, closed).

#### Scenario: Cross-organization isolation
- **WHEN** a coordinator of organization A requests a case of organization B by id
- **THEN** the API responds 404 `NOT_FOUND`
