# Audit Logging and Operational Logging

Two separate streams:

| | Audit events | Operational logs |
|---|---|---|
| Purpose | Who did what to which resource, with which outcome | Diagnose the running system |
| Storage | PostgreSQL `audit_events` (append-only trigger) | stdout (Pino JSON; pretty in development) |
| Access | Administrators of the organization (`GET /admin/audit-events`) | Operators |
| Content | id, time, actor id, organization id, action, resource type/id, outcome, correlation id, policy decision, non-identifying metadata | correlation id, method, path (query stripped), status, duration, module, error class |

## Audited actions (selection)

Authentication (`auth.register`, `auth.email_verified`, `auth.login` success/failure, `auth.logout`, password reset
and change, verification-code issuance and rate limiting), `authorization.denied`, `user.status_changed`,
`membership.granted/revoked`, invitations, `onboarding.*` transitions/reviews/activation, `patient.viewed`,
`patient.updated`, `careTeam.assigned/ended`, `carePlan.*`, `goal.*`, `task.*`, `consent.*` (decisions,
withdrawals, document lifecycle, policy denials), `integration.outbox_retry`.

`AuditService.record()` rejects metadata keys that suggest PHI or secrets (name, email, phone, birth, address,
password, otp, code, token, secret, note, description). Events are written inside the same transaction as the change
they describe where applicable.

## Integrity limits

The trigger blocks UPDATE/DELETE/TRUNCATE for application roles. It is **not tamper-proof** against a database
superuser or someone who can drop the trigger. Production options: write-once object storage export, hash chaining
(`prev_hash` column), or an external SIEM — not implemented in the POC.

## Log redaction

- Request/response bodies, headers and cookies are never serialised; URLs are logged without query strings.
- Pino `redact` covers password, otp, code, token, secret, cookie, authorization, email, phone, name, birthDate
  and `body` paths as defence in depth.
- TypeORM logging is **disabled** (its error logger prints query parameters).
- `apps/api/test/log-redaction.e2e-spec.ts` captures all logs during register → verify → login → reset and asserts no
  password, email, OTP, reset token, session id, or name appears.
