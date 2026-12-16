# consent-management Specification

## Purpose
Treats consent as a first-class, versioned record: what document version a patient saw, what they decided, when and
how, with history preserved.

## Requirements

### Requirement: Versioned consent documents
Each organization SHALL have consent documents (type, title, whether required for onboarding) with numbered
versions. A published version SHALL be immutable and carry its publication time, policy version and a SHA-256 hash of
its content; at most one version per document SHALL be current (published).

#### Scenario: Attempt to modify a published version
- **WHEN** an update to the content of a published version is attempted at the database level
- **THEN** it is rejected and the stored content and hash are unchanged

### Requirement: Consent presentation
Members of an organization SHALL be able to list its current published consent documents with full content of the
current version.

#### Scenario: Patient lists documents
- **WHEN** a patient of organization A lists consent documents
- **THEN** each current document is returned with its version id, version number, content and content hash

### Requirement: Version-specific consent decisions
A patient SHALL record an ACCEPTED or DECLINED decision for a specific published version of a document of their own
organization. Each decision SHALL store patient, organization, document, version, decision, timestamp, acting user,
capture method and policy version, and SHALL be append-only.

#### Scenario: Decision on a non-current version
- **WHEN** a patient submits a decision for a version that is not the current published version
- **THEN** the API responds 409 `CONFLICT`

#### Scenario: Staff cannot decide for a patient
- **WHEN** a coordinator submits a consent decision
- **THEN** the API responds 403 `FORBIDDEN`

#### Scenario: Decision outside the consent step
- **WHEN** a patient whose case is `INFORMATION_PENDING` submits a decision
- **THEN** the API responds 409 `INVALID_STATE_TRANSITION`

### Requirement: Own consent status
A patient SHALL be able to view the current status of each document of their organization (accepted version,
declined, outstanding, or re-consent needed because a newer version was published) and their decision history.

#### Scenario: New version published after acceptance
- **WHEN** a newer version of an accepted document is published
- **THEN** the patient's status for that document is `RECONSENT_REQUIRED`

### Requirement: Consent document authoring and publication
Administrators of an organization SHALL create consent documents, create a new DRAFT version (content, policy
version, material-change flag), edit drafts, and publish a draft. Publishing SHALL record the publisher and time,
compute the content hash, retire the previously published version and never alter it.

#### Scenario: Publish a new version
- **WHEN** an administrator publishes version 2 of a document whose version 1 is published
- **THEN** version 2 is PUBLISHED with a hash of its content, version 1 becomes RETIRED with its content unchanged, and a `consent.version_published` audit event is recorded

#### Scenario: Edit a published version
- **WHEN** an administrator tries to edit a published or retired version
- **THEN** the API responds 409 `INVALID_STATE_TRANSITION`

#### Scenario: Non-administrator
- **WHEN** a coordinator tries to publish a consent document version
- **THEN** the API responds 403 `FORBIDDEN`

### Requirement: Re-consent after material changes
Publishing a version marked as a material change SHALL make earlier acceptances of that document
`RECONSENT_REQUIRED`; onboarding cases waiting for activation SHALL return to `CONSENT_PENDING` when a required
document needs re-consent. Non-material revisions SHALL keep earlier acceptances valid.

#### Scenario: Material change before activation
- **WHEN** a required document receives a material new version while a case is `READY_FOR_ACTIVATION`
- **THEN** the case returns to `CONSENT_PENDING` until the patient accepts the new version

### Requirement: Consent withdrawal
A patient SHALL withdraw an accepted document with an optional reason. Withdrawal SHALL append a WITHDRAWN decision
referencing the superseded decision, be audited, update the FHIR Consent, and SHALL NOT delete the account, previous
decisions or medical records.

#### Scenario: Withdraw treatment consent
- **WHEN** an active patient withdraws their TREATMENT consent
- **THEN** the document status becomes `WITHDRAWN`, both the acceptance and the withdrawal remain in the history, and the account stays active

#### Scenario: Withdraw something not accepted
- **WHEN** a patient withdraws a document they have not accepted
- **THEN** the API responds 409 `INVALID_STATE_TRANSITION`

#### Scenario: Another patient's consent
- **WHEN** patient A tries to withdraw or read patient B's consent records
- **THEN** the API responds 403 `FORBIDDEN` (or 404 for another organization)

### Requirement: Staff consent visibility
Coordinators of the organization and assigned clinicians SHALL view a patient's consent status and decision
history; administrators without those roles SHALL NOT.

#### Scenario: Unassigned clinician
- **WHEN** an unassigned clinician requests a patient's consent history
- **THEN** the API responds 403 `FORBIDDEN`

### Requirement: Central consent policy
Operations SHALL be checked against a single documented policy mapping operations to required document types.
Clinician care-plan, goal and task writes SHALL require the patient's current acceptance of the organization's
TREATMENT document if one is published. Operations not in the map SHALL NOT be blocked by consent state, and
consent SHALL NOT replace authorization.

#### Scenario: Unrelated operation after withdrawal
- **WHEN** a patient who withdrew TREATMENT consent views their profile or manages their consent
- **THEN** the request succeeds

### Requirement: FHIR Consent representation
Each patient-document consent state SHALL be represented as a FHIR `Consent` (status active, rejected or inactive;
patient reference; date; policy reference to the document version) once the patient's FHIR record exists.

#### Scenario: Withdrawal reflected in FHIR
- **WHEN** a withdrawal is synchronised
- **THEN** the corresponding FHIR Consent has `status: inactive`
