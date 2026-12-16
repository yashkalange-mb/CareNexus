# email-notifications Specification

## Purpose
Tells users when something needs their attention, in-app and by email, without exposing clinical information and
with delivery tracked honestly.

## Requirements

### Requirement: In-app notifications
The system SHALL create notifications for a user (title, short PHI-free message, link) and let only that user list
them with pagination, read one, and mark it read.

#### Scenario: Another user's notification
- **WHEN** a user requests or marks read a notification belonging to someone else
- **THEN** the API responds 404 `NOT_FOUND`

### Requirement: Email delivery with tracking
Notifications marked for email SHALL be delivered through the outbox. Each attempt SHALL be recorded with outcome and
error class; transient failures SHALL be retried with backoff up to a limit; permanent failures SHALL stop. Emails
SHALL contain no clinical details or secrets in subject or body, and acceptance by the provider SHALL be recorded as
`SENT`, not as delivered.

#### Scenario: Transient SMTP failure
- **WHEN** the first send fails with a 4xx SMTP response and the second succeeds
- **THEN** two attempts are recorded (FAILED, SENT) and the notification email status is `SENT`

#### Scenario: Retried delivery does not duplicate
- **WHEN** the same notification's delivery is processed again after success
- **THEN** no second email is sent

### Requirement: Optional messages respect communication consent
Optional notifications (e.g. new task notices) SHALL be emailed only if the patient's COMMUNICATIONS consent policy
allows it; the in-app notification is still created.

#### Scenario: Communications consent declined
- **WHEN** a task is assigned to a patient who declined communications consent
- **THEN** an in-app notification exists and no email is queued

### Requirement: Workflow notifications
Patients SHALL be notified of identity-review outcomes, activation, care plan activation, new tasks assigned to them
and consent documents requiring re-consent.

#### Scenario: Care plan activated
- **WHEN** a clinician activates a patient's care plan
- **THEN** the patient receives an in-app notification linking to the plan
