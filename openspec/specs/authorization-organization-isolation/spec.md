# authorization-organization-isolation Specification

## Purpose
Defines who may do what to which resources: organizations, memberships and roles, a single central policy decision
point, and the guarantee that data never crosses organizations or role boundaries implicitly.

## Requirements

### Requirement: Organization membership grants roles
A user SHALL hold roles only through active memberships in specific organizations (PATIENT, CLINICIAN,
COORDINATOR, ADMIN). Having an account SHALL grant no access to any organization.

#### Scenario: Account without membership
- **WHEN** a verified user with no membership calls an organization-scoped endpoint
- **THEN** the API responds 403 `FORBIDDEN`

### Requirement: Centralized policy decisions
Every protected operation SHALL be authorized on the server by a central policy that considers the action, the
caller's memberships in the resource's organization, and the caller's relationship to the resource. Frontend route
guards SHALL NOT be relied on for security.

#### Scenario: Role lacks permission
- **WHEN** a PATIENT calls an administrator endpoint
- **THEN** the API responds 403 `FORBIDDEN` and an `authorization.denied` audit event is recorded

### Requirement: Organization isolation
Resources SHALL be reachable only by members of the organization that owns them; identifiers of another
organization's resources SHALL behave as not found or forbidden.

#### Scenario: Cross-organization access
- **WHEN** an administrator of organization A requests a user that belongs only to organization B
- **THEN** the API responds 404 `NOT_FOUND`

### Requirement: Administrators have no implicit clinical access
The ADMIN role SHALL permit account, membership and configuration management within its organizations but SHALL
NOT grant access to clinical resources unless another role and relationship permits it.

#### Scenario: Admin reads a care plan
- **WHEN** a user whose only role is ADMIN requests a patient's care plan
- **THEN** the API responds 403 `FORBIDDEN`

### Requirement: Membership management is authorized and audited
Only administrators of an organization SHALL grant or revoke memberships in it; they SHALL NOT change their own
roles; every change SHALL be audited.

#### Scenario: Self-escalation attempt
- **WHEN** an administrator tries to add or remove a role on their own account
- **THEN** the API responds 403 `FORBIDDEN` and the attempt is audited

#### Scenario: Role granted
- **WHEN** an administrator grants CLINICIAN to a member of the same organization
- **THEN** the membership is created, the target's sessions are revoked so new privileges apply on next login, and a `membership.granted` audit event is recorded

### Requirement: Administrators can disable accounts
Administrators SHALL be able to disable and re-enable accounts of members of their organizations, but not their own.

#### Scenario: Disable a member
- **WHEN** an administrator disables a clinician in the same organization
- **THEN** the account status becomes `DISABLED`, its sessions stop working and the action is audited
