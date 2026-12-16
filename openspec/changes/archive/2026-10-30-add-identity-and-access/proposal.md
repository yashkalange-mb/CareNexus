# Proposal

## Why

Every CareNexus workflow handles protected health information, so the platform needs first-party account security
(registration, email verification, login, recovery, sessions), an explicit organization/role model, centralized
resource-level authorization and an audit trail before any clinical capability is built.

## What Changes

- Account registration with Joi-validated input, normalized unique email, Argon2id password hashing and required terms acceptance. Public registration never grants a role or organization membership.
- Email verification with short-lived, single-use, attempt-limited 6-digit OTPs stored only as keyed hashes.
- Login / logout / current user backed by server-side sessions in PostgreSQL and an opaque HttpOnly cookie; session rotation on login; idle and absolute expiry; immediate effect of account disablement and password reset.
- Password recovery with single-use, expiring reset tokens stored only as hashes; reset revokes existing sessions.
- CSRF protection for state-changing requests; rate limiting for authentication endpoints; account lockout after repeated failures; generic responses that never reveal account existence.
- Organizations, memberships and per-membership roles (PATIENT, CLINICIAN, COORDINATOR, ADMIN).
- A central authorization policy service; administrators manage memberships but receive no implicit clinical access.
- Append-only audit events for security-relevant actions.

Out of scope: MFA (the design leaves an extension point), SSO/federation, account self-deletion.

## Capabilities

### New Capabilities
- `authentication-identity`: registration, email verification, login, sessions, logout, password recovery, account status.
- `authorization-organization-isolation`: organizations, memberships, roles, centralized policy decisions and isolation guarantees.
- `audit-logging`: recording, protection and restricted retrieval of audit events.

### Modified Capabilities

## Impact

New API modules `identity`, `organizations`, `authorization`, `audit`, `notifications` (email delivery for OTP and reset);
migration adding users, memberships, sessions, verification challenges, reset tokens, audit events. New web pages: login,
register, verify email, forgot/reset password, account security. Dependencies: argon2, express-session,
connect-pg-simple, csrf-csrf, cookie-parser, @nestjs/throttler, nodemailer.
