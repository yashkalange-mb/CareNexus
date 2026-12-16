# Spec Delta

## Purpose

Treats consent as a first-class, versioned record: what document version a patient saw, what they decided, when and
how, with history preserved.

## ADDED Requirements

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
