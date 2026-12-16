# Authentication and Sessions

CareNexus authenticates users itself (no external identity provider).

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (SPA)
  participant A as API
  participant DB as PostgreSQL
  participant M as Mail provider
  B->>A: GET /auth/csrf
  A->>DB: create anonymous session (csrfIssued)
  A-->>B: {csrfToken} + Set-Cookie carenexus.sid (HttpOnly, SameSite=Lax, Path=/api)
  B->>A: POST /auth/register (X-CSRF-Token)
  A->>A: Joi validation · Argon2id hash
  A->>DB: user PENDING_VERIFICATION · OTP HMAC (10 min, 5 attempts)
  A->>M: 6-digit code
  A-->>B: 202 generic message
  B->>A: POST /auth/verify-email {email, code}
  A->>DB: atomic attempt++ · compare HMAC · consume · ACTIVE · emit emailVerified
  B->>A: POST /auth/login
  A->>DB: verify Argon2id (dummy hash if unknown) · lockout counters
  A->>A: session.regenerate() (new id) · {userId, sessionVersion, authenticatedAt}
  A-->>B: 200 user + new session cookie
  B->>A: any request
  A->>DB: SessionAuthGuard: load user status, session_version, memberships
  A-->>B: 401 if disabled / version changed / absolute lifetime exceeded
```

## Controls

| Control | Implementation |
|---|---|
| Password hashing | Argon2id (m=19 MiB, t=2, p=1); 12–128 chars, letter + digit; length checked before hashing |
| Account enumeration | Identical responses for register / resend / forgot; unknown-email login verifies against a dummy hash |
| OTP | `crypto.randomInt`, HMAC-SHA256 with `TOKEN_HMAC_SECRET` bound to the challenge id, 10-minute TTL, 5 attempts (atomic counter), superseded on resend, 5 per hour per account |
| Reset tokens | 256-bit, HMAC stored, 30-minute TTL, single use (conditional update), newest link only, 3 per hour; link uses a URL **fragment** so the token never reaches servers/proxies |
| Lockout | 5 consecutive failures → 15 minutes (generic error during lockout) |
| Rate limiting | `@nestjs/throttler` on credential/secret endpoints (`RATE_LIMIT_AUTH_PER_MINUTE` per IP per route); `/auth/me`, `/auth/csrf`, `/auth/logout` are exempt |
| Sessions | express-session + connect-pg-simple; cookie `HttpOnly`, `SameSite=Lax`, `Secure` when `COOKIE_SECURE=true`, `Path=/api`; idle TTL (`SESSION_TTL_SECONDS`, rolling) + absolute lifetime (`SESSION_ABSOLUTE_TTL_SECONDS`) |
| Session fixation | `regenerate()` on login and password change |
| Revocation | `users.session_version` bumped on password reset/change, disablement and role changes → every existing session fails on its next request; rows are also purged |
| CSRF | csrf-csrf double-submit token HMAC-bound to the session id, required on all non-GET requests (including login/register); SPA keeps it in memory |
| Token storage in the browser | None. No auth data in localStorage/sessionStorage (verified in a browser test) |

## MFA readiness

`SessionService.establish()` is the single place a credential check becomes a session. An MFA step would establish
the session in a "second factor pending" state there. Email OTP verification is **not** MFA.
