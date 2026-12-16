# administration Specification

## Purpose
Gives organization administrators the operational controls they need — accounts, roles, documents, notification
status, audit and integration health — without granting clinical record access or exposing secrets.

## Requirements

### Requirement: Notification delivery status
Administrators SHALL list notification deliveries of their organization (kind, channel, status, attempts, error
class, time) without message content or recipient email addresses.

#### Scenario: Non-administrator
- **WHEN** a coordinator requests notification delivery status
- **THEN** the API responds 403 `FORBIDDEN`

### Requirement: Administrative dashboard
Administrators SHALL see counts of members by role and status, pending invitations, failed outbox events, failed
notification deliveries and the FHIR integration status for their organization.

#### Scenario: Admin dashboard contains no clinical data
- **WHEN** an administrator loads the dashboard
- **THEN** the response contains only counts and statuses, no patient names or clinical content
