# Design

## Context

Builds on the foundation (Joi pipe, error envelope, Pino redaction, TypeORM migrations). See proposal.md for scope.

## Goals / Non-Goals

**Goals:** first-party account security using maintained libraries; one place where authorization decisions are made;
audit coverage from the first protected endpoint.

**Non-Goals:** MFA, SSO, distributed rate limiting (single API instance in the POC).

## Decisions

### Sessions
- `express-session` + `connect-pg-simple` (table `user_sessions`, created by migration, pruned by the store). Cookie:
  `HttpOnly`, `SameSite=Lax`, `Secure` when `COOKIE_SECURE=true`, `path=/api`, rolling idle TTL
  (`SESSION_TTL_SECONDS`) plus an absolute lifetime (`SESSION_ABSOLUTE_TTL_SECONDS`, checked by the guard).
- Session payload: `{ userId, sessionVersion, authenticatedAt }` only. `users.session_version` is incremented on
  password reset/change, disablement and role changes; `SessionAuthGuard` loads the user on every request and rejects
  a mismatched version or non-ACTIVE status, so revocation is immediate without enumerating sessions. Logout
  additionally destroys the session row.
- `req.session.regenerate()` on login (prevents fixation). Alternatives: JWT in cookies (rejected: revocation
  complexity, no benefit for a single-origin SPA).

### CSRF
- `csrf-csrf` (double-submit, HMAC bound to the session id) with `cookie-parser`. `GET /auth/csrf` saves the session
  (so anonymous visitors get a stable session id) and returns a token; the SPA keeps it in memory and sends
  `X-CSRF-Token`. After login the session id rotates, so the client fetches a new token (the client retries once on
  `CSRF_INVALID`). SameSite=Lax is a second layer.

### Credentials and one-time secrets
- Argon2id (`argon2` package, OWASP parameters m=19456 KiB, t=2, p=1). Password length validated before hashing.
  Unknown-email logins verify against a fixed dummy hash to equalise timing.
- OTP: `crypto.randomInt(0, 1e6)` zero-padded; stored as `HMAC-SHA256(TOKEN_HMAC_SECRET, challengeId:code)`;
  compared with `timingSafeEqual`; `attempts` incremented atomically (`UPDATE … SET attempts = attempts + 1 …
  RETURNING`) so concurrent guesses cannot exceed the limit.
- Reset (and later invitation) tokens: 32 random bytes base64url; stored as `HMAC-SHA256(secret, token)`; lookup by
  hash; consumed with a conditional `UPDATE … WHERE used_at IS NULL` so a token cannot be used twice concurrently.
- Lockout: `failed_login_count`/`locked_until` on the user; 5 failures → 15 minutes.

### Rate limiting
- `@nestjs/throttler` (in-memory store) on the auth controller: `RATE_LIMIT_AUTH_PER_MINUTE` per IP per route.
  Per-account limits (OTP resend 5/hour, verification attempts, lockout) are stored in PostgreSQL so they are
  independent of the client address. A shared store (Redis) is required for multi-instance deployments.

### Authorization
- `AuthorizationService.can(actor, action, ctx)` with a declarative `POLICIES` table mapping action → allowed roles
  and an optional relationship predicate (`self`, `assignedClinician`, `sameOrganization`). Controllers call
  `authorize()` which audits denials and throws 403. `Actor` is built once per request by the session guard: user id,
  status and active memberships `{organizationId, role}`.
- Organization scoping: every query for organization-owned data filters by organization ids in which the actor holds
  a role permitted for that action; a resource from another organization returns 404 to avoid confirming existence.

### Staff onboarding
- Staff register publicly (no role) and an organization administrator grants a role by email
  (`POST /admin/organizations/:id/memberships`). Patients join through invitations (patient-onboarding capability).

### Logging of database errors
- TypeORM logging is disabled entirely because its error logger prints query parameters (potential PHI).

### Audit
- `audit_events` table; a trigger raises on UPDATE/DELETE. `AuditService.record()` writes within the caller's
  transaction when given an `EntityManager`, otherwise standalone. This is append-only at the application and
  database-privilege level, **not** tamper-proof against a database superuser; hash chaining or external WORM storage
  is documented as a production gap.

### Email
- `notifications` module with an `EmailProvider` interface: `SmtpEmailProvider` (nodemailer) and the development/test
  `PreviewEmailProvider` (in-memory ring buffer, readable via `GET /api/v1/dev/mail` only when `NODE_ENV=development`).
  Templates are plain functions; subjects contain no PHI. Auth emails are sent after the transaction commits; a
  delivery failure is logged (without recipient) and does not change the generic API response.

### MFA extension point
- `SessionService.establish()` is the single place a login becomes a session; a future MFA step would hold the
  session in a `pending_second_factor` state there instead of setting `userId`.

## Risks / Trade-offs

- [In-memory throttler resets on restart and is per-instance] → documented; DB-backed per-account limits cover the
  most sensitive paths.
- [Anonymous sessions created by `/auth/csrf`] → short idle TTL and store pruning bound the table size.
- [Audit table not tamper-evident] → documented as a production gap.

## Migration Plan

Migration `IdentityAndAccess` adds tables; `migration:revert` drops them.
