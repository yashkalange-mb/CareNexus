# Tasks

## 1. Data model

- [x] 1.1 Migration for users, organization_memberships, user_sessions, email_verification_challenges, password_reset_tokens, audit_events (with append-only trigger); verify migration run/revert and the trigger e2e test

## 2. Core services

- [x] 2.1 Password hashing, OTP and token services; verify unit tests for hashing, OTP expiry/reuse/attempts, token hashing
- [x] 2.2 Audit service; verify unit test that metadata containing PHI-like keys is rejected and e2e append-only test
- [x] 2.3 Email provider abstraction, SMTP + preview providers, templates; verify unit tests that subjects contain no PHI and preview provider is refused in production

## 3. Authentication API

- [x] 3.1 Session + CSRF middleware, session guard, current-actor decorator; verify e2e: no cookie → 401, missing CSRF → 403
- [x] 3.2 Register, verify-email, resend, login, logout, me, forgot/reset password, change password; verify e2e scenarios in auth.e2e-spec.ts
- [x] 3.3 Rate limiting and lockout; verify e2e 429 and lockout tests
- [x] 3.4 Log redaction check; verify e2e test capturing logs during auth flows contains no password, OTP, token, email or cookie

## 4. Authorization

- [x] 4.1 Organizations/memberships module and AuthorizationService policy table; verify unit policy-matrix tests
- [x] 4.2 Admin user/membership/status endpoints and audit listing; verify e2e isolation tests (cross-org 404, self-escalation 403, admin disable revokes sessions, non-admin audit 403)

## 5. Web

- [x] 5.1 Auth provider, login/register/verify/forgot/reset pages, account security page; verify Vitest form tests
