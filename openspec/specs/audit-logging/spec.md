# audit-logging Specification

## Purpose
Provides an append-only, access-restricted record of security- and privacy-relevant actions that contains enough
metadata to investigate events without storing patient information or secrets.

## Requirements

### Requirement: Audit events for security-relevant actions
The system SHALL record an audit event for registrations, verification outcomes, login successes and failures,
logouts, password resets and changes, account status changes, membership changes and authorization denials of
protected operations.

#### Scenario: Failed login audited
- **WHEN** a login fails
- **THEN** an `auth.login` event with outcome `FAILURE` is recorded without the submitted email or password

### Requirement: Audit event content
Each event SHALL contain id, timestamp, actor user id (if any), organization id (if any), action, resource type,
resource id, outcome, correlation id and, where relevant, the policy decision. It SHALL NOT contain names, emails,
phone numbers, clinical content, passwords, codes or tokens.

#### Scenario: Event shape
- **WHEN** an administrator disables an account
- **THEN** the recorded event has actor, organization, action `user.status_changed`, resource `User/<id>`, outcome `SUCCESS` and the correlation id of the request

### Requirement: Audit records are append-only
The application SHALL expose no API to modify or delete audit events, and the database SHALL reject updates and
deletes of audit rows.

#### Scenario: Direct update attempt
- **WHEN** an UPDATE or DELETE is issued against the audit table
- **THEN** the database raises an error and the row is unchanged

### Requirement: Restricted audit access
Only administrators SHALL list audit events, and only for their own organizations, with pagination and filters by
action, outcome and date range.

#### Scenario: Non-admin request
- **WHEN** a clinician requests `GET /api/v1/admin/audit-events`
- **THEN** the API responds 403 `FORBIDDEN`
