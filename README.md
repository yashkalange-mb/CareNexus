# CareNexus

CareNexus is a proof-of-concept healthcare coordination platform. It connects patients, clinicians, care
coordinators and administrators around onboarding, care teams, care plans, goals, tasks and consent. Clinical data
is stored in a Medplum FHIR R4 server, and application data lives in PostgreSQL.

> **Status:** proof of concept with synthetic data only. CareNexus is **not HIPAA compliant** and must not be used
> with real patient data. See [Security](#17-security-notes) and [Production gaps](#22-production-readiness-gaps).

## Contents

1. [Project overview](#1-project-overview)
2. [Architecture](#2-architecture)
3. [Technology stack](#3-technology-stack)
4. [Prerequisites](#4-prerequisites)
5. [Environment variables](#5-environment-variables)
6. [Local setup](#6-local-setup)
7. [Database and migrations](#7-database-and-migrations)
8. [Seed data and demo accounts](#8-seed-data-and-demo-accounts)
9. [Authentication flow](#9-authentication-flow)
10. [Authorization model](#10-authorization-model)
11. [Onboarding state machine](#11-onboarding-state-machine)
12. [Consent model](#12-consent-model)
13. [Medplum configuration](#13-medplum-configuration)
14. [FHIR resource mappings](#14-fhir-resource-mappings)
15. [API documentation](#15-api-documentation)
16. [Testing](#16-testing)
17. [Security notes](#17-security-notes)
18. [Docker](#18-docker)
19. [CI](#19-ci)
20. [Troubleshooting](#20-troubleshooting)
21. [Known limitations](#21-known-limitations)
22. [Production readiness gaps](#22-production-readiness-gaps)

## 1. Project overview

| Portal | Capabilities |
|---|---|
| **Patient** | Accept an invitation, verify email, complete onboarding, review and accept or withdraw consents, view the care team, care plans, goals and tasks, start or complete their own tasks, manage profile, password and notifications |
| **Clinician** | Dashboard, assigned patients only, patient profile, care plans, goals and tasks (create, edit, transition), consent status, onboarding progress of assigned patients |
| **Care coordinator** | Dashboard, organization patient directory, invitations, onboarding queue, identity review (approve, request corrections, reject), activation, care-team assignment |
| **Administrator** | Users and roles, organizations, invitations, onboarding activation, consent documents and versions, audit log, notification delivery status, system and integration health. Administrators have **no clinical access** |

## 2. Architecture

The system is a modular monolith: one NestJS API, one React SPA, PostgreSQL and a Medplum FHIR server that runs
locally in Docker (`docker-compose.medplum.yml`). Details
and diagrams are in [`docs/architecture/`](docs/architecture/overview.md):

- [overview](docs/architecture/overview.md)
- [data model](docs/architecture/data-model.md)
- [authentication](docs/architecture/authentication.md)
- [authorization](docs/architecture/authorization.md)
- [onboarding](docs/architecture/onboarding.md)
- [consent](docs/architecture/consent.md)
- [FHIR integration](docs/architecture/fhir-integration.md)
- [audit & logging](docs/architecture/audit-and-logging.md)
- [security](docs/architecture/security.md)

Frontend and demo documentation:

- [frontend architecture](docs/FRONTEND_ARCHITECTURE.md) and [design system](docs/DESIGN_SYSTEM.md)
- [demo runbook](docs/DEMO_RUNBOOK.md)
- [UI/UX audit](docs/UI_UX_AUDIT.md) and [validation report](docs/UI_UX_VALIDATION_REPORT.md)

```
apps/api     NestJS API (/api/v1, Swagger at /api/docs)
apps/web     React + Vite SPA
openspec/    OpenSpec specifications (specs/) and archived changes (changes/archive/)
docs/        Architecture documentation
scripts/     Repository checks (forbidden dependencies)
```

Data ownership:

- **PostgreSQL** holds accounts, sessions, organizations, memberships, onboarding workflow, care-team assignments, consent history, notifications, audit events and the integration outbox.
- **Medplum** holds Patient demographics after activation, plus CarePlan, Goal, Task, CareTeam, Consent and Practitioner resources.
- PostgreSQL keeps only references, versions and status projections for FHIR-owned resources.

## 3. Technology stack

- **Frontend:**
  - React 19, TypeScript (strict), Vite.
  - Tailwind CSS 4, shadcn/ui (Radix primitives), Lucide icons.
  - React Router, Axios, React Hook Form with Joi resolvers.
  - Tests: Vitest and React Testing Library.
- **Backend:**
  - NestJS 11, TypeORM 1.x, PostgreSQL 16.
  - Joi validation, including the environment schema.
  - express-session + connect-pg-simple, csrf-csrf, Argon2id, @nestjs/throttler.
  - Medplum SDK (`@medplum/core`), Pino (nestjs-pino), Swagger.
  - Tests: Jest and Supertest.
- **Infrastructure:** Docker Compose, GitHub Actions, OpenSpec (`@fission-ai/openspec`).

These are deliberately **not** used: Keycloak, Prisma, TanStack Query, class-validator/class-transformer, Zod, browser token storage and microservices. `npm run check:forbidden` enforces this.

## 4. Prerequisites

- Node.js **22.18 or later** (required by `@medplum/core`) and npm 10.
- PostgreSQL 16, either local or through Docker Compose.
- Docker with Compose v2, for the local Medplum server. Without it, run with `MEDPLUM_MODE=disabled`.
- Optional: an SMTP sink such as Mailpit (`docker compose --profile dev up mailpit`).

## 5. Environment variables

Copy `.env.example` to `apps/api/.env` for local development; the API reads `.env` from its working directory. For
Docker Compose, copy it to `.env` at the repository root. Never commit real secrets. The API validates all variables
with Joi at startup and refuses to start with invalid values.

| Variable | Purpose |
|---|---|
| `NODE_ENV` | `development`, `test` or `production` |
| `PORT`, `LOG_LEVEL`, `TRUST_PROXY`, `BODY_LIMIT`, `SWAGGER_ENABLED` | Server basics. Swagger is on by default outside production |
| `DATABASE_URL`, `DATABASE_SSL` | PostgreSQL connection |
| `FRONTEND_URL` | Allowed CORS origin and the base URL for email links (must be https in production) |
| `SESSION_SECRET` | Signs session cookies (≥32 chars; ≥48 in production) |
| `SESSION_COOKIE_NAME`, `SESSION_TTL_SECONDS`, `SESSION_ABSOLUTE_TTL_SECONDS` | Session cookie name, idle timeout (rolling) and absolute lifetime |
| `COOKIE_SECURE`, `COOKIE_DOMAIN` | Must be `COOKIE_SECURE=true` in production |
| `CSRF_SECRET` | CSRF token HMAC secret |
| `TOKEN_HMAC_SECRET` | Keyed hash for OTP, reset and invitation token verifiers |
| `EMAIL_PROVIDER` | `resend` (Resend API, the default), `smtp`, or `preview` (development/test only; rejected in production) |
| `RESEND_API_KEY` | Resend API key; required when `EMAIL_PROVIDER=resend`. `EMAIL_FROM` must use a domain verified in Resend |
| `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` | Email delivery |
| `MEDPLUM_MODE` | `enabled` or `disabled` (required; there is no silent fallback) |
| `MEDPLUM_BASE_URL`, `MEDPLUM_CLIENT_ID`, `MEDPLUM_CLIENT_SECRET`, `MEDPLUM_TIMEOUT_MS` | Medplum client credentials, used server-side only. The base URL defaults to the local server, `http://localhost:8103/`. `npm run medplum:bootstrap` fills in the client ID and secret |
| `MEDPLUM_ADMIN_EMAIL`, `MEDPLUM_ADMIN_PASSWORD` | `medplum:bootstrap` only: the admin of the local Medplum project (default `medplum-admin@carenexus.test`; random password if unset) |
| `MEDPLUM_POSTGRES_PASSWORD`, `MEDPLUM_REDIS_PASSWORD` | Optional overrides for the local Medplum database and Redis (`docker-compose.medplum.yml`; dev defaults, not exposed outside Docker) |
| `OUTBOX_WORKER_ENABLED`, `OUTBOX_POLL_INTERVAL_MS` | Background worker for FHIR synchronisation and emails |
| `RATE_LIMIT_AUTH_PER_MINUTE` | Per-IP, per-route limit on authentication endpoints |
| `POSTGRES_PASSWORD` | Docker Compose only |
| `SEED_PASSWORD` | Optional; the password for seeded demo accounts (random if unset) |
| `VITE_API_BASE_URL` (web) | Optional API base path (default `/api/v1`). Never put secrets in `VITE_*` variables |
| `VITE_DEV_API_PROXY` (web) | Dev-server proxy target (default `http://localhost:3000`) |
| `TEST_DATABASE_URL` | Database for API integration tests. It is **dropped and recreated** on every run |

Production startup fails on any of these:

- `EMAIL_PROVIDER=preview`
- `COOKIE_SECURE=false`
- a non-https `FRONTEND_URL`
- a short session secret
- placeholder (`change-me…`) secrets

Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

## 6. Local setup

```bash
npm ci
```

```bash
cp .env.example apps/api/.env   # then edit the secrets
```

Start PostgreSQL. Either use Docker:

```bash
docker compose up -d postgres
```

Or use a local PostgreSQL 16 with role `carenexus`, password `carenexus_dev` and database `carenexus`.

Start the local Medplum server. The first start takes about a minute while Medplum migrates its database:

```bash
npm run medplum:up
```

Create the CareNexus project and ClientApplication in Medplum, and write the credentials to `apps/api/.env`. This sets
`MEDPLUM_MODE=enabled`. It is safe to re-run.

```bash
npm run medplum:bootstrap -- --env-file apps/api/.env
```

Apply the migrations and seed synthetic data:

```bash
npm run migration:run -w apps/api
```

```bash
SEED_PASSWORD='Synthetic-demo-2026' npm run seed -w apps/api
```

Run the API (http://localhost:3000) and the web app (http://localhost:5173) in two terminals:

```bash
npm run start:dev -w apps/api
```

```bash
npm run dev -w apps/web
```

The Vite dev server proxies `/api` to the API, so the session cookie is same-origin.

For local email, either:

- run Mailpit (`docker compose --profile dev up -d mailpit`, UI at http://localhost:8025) with `EMAIL_PROVIDER=smtp` (the default is `resend`), or
- set `EMAIL_PROVIDER=preview` in development and read messages at `GET /api/v1/dev/mail`.

## 7. Database and migrations

- `synchronize` is always off. The schema changes only through the migrations in `apps/api/src/database/migrations/` (7 migrations).
- Commands (all with `-w apps/api`):
  - `npm run migration:run`
  - `npm run migration:revert`
  - `npm run migration:show`
- `npm run migration:verify -w apps/api` applies every migration, reverts all of them, checks the schema is empty and applies them again. **Run it only against a disposable database.** CI runs it.
- Database triggers enforce append-only `audit_events` and `consent_decisions`, and make published consent versions immutable.

The entity model and indexes are described in [data-model.md](docs/architecture/data-model.md).

## 8. Seed data and demo accounts

`npm run seed -w apps/api` refuses to run when `NODE_ENV=production`. It is idempotent and creates **synthetic**
data only:

- the organizations "Synthetic Health Network" and "Synthetic Community Clinic";
- consent documents: Treatment (required), Privacy notice (required) and Communications (optional).

Every account uses the `SEED_PASSWORD` you set. If it is unset, the seed generates a random password and prints it once.

| Email | Role | State |
|---|---|---|
| `admin@carenexus.test` | Administrator | |
| `coordinator@carenexus.test` | Care coordinator | |
| `clinician@carenexus.test` | Clinician | Assigned to Alex |
| `clinician2@carenexus.test` | Clinician | No assignments |
| `patient.alex@carenexus.test` | Patient | ACTIVE, all consents accepted |
| `patient.drew@carenexus.test` | Patient | CONSENT_PENDING |
| `patient.blair@carenexus.test` | Patient | IDENTITY_REVIEW_PENDING |
| `patient.emery@carenexus.test` | Patient | INFORMATION_PENDING |
| `patient.casey@carenexus.test` | Patient | INVITED (no account yet) |

Care plans are seeded only when `MEDPLUM_MODE=enabled`. In integration-disabled mode, care-plan pages show the
"clinical data service unavailable" state.

## 9. Authentication flow

1. Register: the server hashes the password with Argon2id and emails a 6-digit code.
2. Verify the email with that code.
3. Log in. The server creates a session, rotates the session id and sets an `HttpOnly`, `SameSite=Lax` cookie.
4. Every request reloads the account status and session version, so disablement, password changes and role changes take effect immediately.
5. Log out, which destroys the session.

Other controls:

- Password reset uses a single-use, 30-minute link token carried in the URL fragment.
- State-changing requests require a CSRF token from `GET /auth/csrf`. The SPA keeps it in memory.
- No token is ever stored in `localStorage` or `sessionStorage`.

Details are in [authentication.md](docs/architecture/authentication.md).

## 10. Authorization model

The server decides every request through one central policy table (`apps/api/src/authorization/policies.ts`). Each
entry maps an action and a role to a scope:

- `organization`: any resource in the organization.
- `self`: the patient's own records.
- `careTeam`: only patients with an active assignment.

Rules:

- Resources in another organization return **404**.
- Other denials return **403** and are audited.
- Care-team assignments in PostgreSQL decide clinician access; the FHIR CareTeam is only a projection.
- Administrators manage users, roles and configuration but cannot read clinical data or change their own roles.

The full matrix is in [authorization.md](docs/architecture/authorization.md).

## 11. Onboarding state machine

`INVITED → EMAIL_PENDING → EMAIL_VERIFIED → INFORMATION_PENDING → IDENTITY_REVIEW_PENDING → CONSENT_PENDING →
READY_FOR_ACTIVATION → ACTIVE`

The flow can also end in `REJECTED` or `CANCELLED`, and identity review can send a case back to `INFORMATION_PENDING`.
Every transition, and who may trigger it, is declared in `apps/api/src/onboarding/onboarding-state-machine.ts`, and
clients cannot set a status directly. Email verification is not identity verification: identity review is a recorded
staff decision. Diagram: [onboarding.md](docs/architecture/onboarding.md).

## 12. Consent model

- Consent documents have versions. Published versions are immutable, carry a SHA-256 hash and a policy version.
- Decisions (accept, decline, withdraw) are append-only. Withdrawal adds a new record and never deletes history.
- Material revisions require re-consent.
- The central `ConsentPolicyService` decides two operations:
  - Clinician care-plan, goal and task writes require a current TREATMENT acceptance; otherwise the API returns 409 `CONSENT_REQUIRED`.
  - Optional emails require COMMUNICATIONS consent.
- The current state is mirrored to FHIR `Consent` resources.
- The assumptions in [consent.md](docs/architecture/consent.md) need legal and compliance review.

## 13. Medplum configuration

Medplum runs locally from `docker-compose.medplum.yml`. The images are pinned to `5.2.12`, the same version as the
`@medplum/core` SDK. All ports bind to `127.0.0.1`.

| Service | URL |
|---|---|
| Medplum FHIR API | http://localhost:8103/ (FHIR base `http://localhost:8103/fhir/R4`) |
| Medplum admin UI | http://localhost:3100/ (sign in as the project admin created by `medplum:bootstrap`) |

Commands:

- `npm run medplum:up`: start Medplum, its PostgreSQL and Redis, and wait until healthy.
- `npm run medplum:down`: stop them. Data persists in the `carenexus_medplum-pgdata` volume; add `-- -v` to delete it.
- `npm run medplum:bootstrap -- --env-file apps/api/.env`: idempotent. It creates or reuses:
  - a Medplum user and the project **CareNexus (local)**;
  - an **AccessPolicy** that allows create/read/update/search on Patient, Practitioner, CareTeam, CarePlan, Goal, Task and Consent, plus read/search on Organization (for the readiness probe). Everything else is denied;
  - a **ClientApplication** "CareNexus API" bound to that policy.

  It then writes `MEDPLUM_MODE=enabled`, `MEDPLUM_BASE_URL`, `MEDPLUM_CLIENT_ID` and `MEDPLUM_CLIENT_SECRET` to the
  env file. Without `--env-file` it prints them. The script refuses to run against a non-localhost Medplum.

After bootstrapping:

1. Restart the API. Check `GET /api/v1/health/readiness`. It reports `fhir: ok | degraded | disabled` without configuration details.
2. Run the live tests against the local server:

```bash
set -a; . apps/api/.env; set +a; npm run test:medplum-live -w apps/api
```

Credentials stay on the server and never reach the browser.

> On first start Medplum also creates its own super-admin, `admin@example.com` / `medplum_admin`. It is reachable
> only from this machine. Change its password in the admin UI if the machine is shared.

To use a hosted or remote Medplum instead, set `MEDPLUM_BASE_URL` and create the ClientApplication and access policy
above in that project by hand.

With `MEDPLUM_MODE=disabled`:

- FHIR-backed endpoints return `503 INTEGRATION_DISABLED`.
- The UI shows a persistent banner.
- Onboarding, consent and care-team work continue; the related FHIR synchronisation waits in the outbox until an administrator retries it.

> The live Medplum suite passes against the local Medplum 5.2.12 server. The other automated tests use Medplum's
> `MockClient` test double.

## 14. FHIR resource mappings

| CareNexus | FHIR R4 |
|---|---|
| Activated patient | `Patient` (identifier `…/sid/patient\|<profileId>`) |
| Staff member | `Practitioner` |
| Care-team assignments | `CareTeam` (projection of PostgreSQL assignments) |
| Care plan (DRAFT, ACTIVE, ON_HOLD, COMPLETED, REVOKED) | `CarePlan.status` (draft, active, on-hold, completed, revoked) |
| Goal (ACTIVE, ON_HOLD, COMPLETED, CANCELLED) | `Goal.lifecycleStatus` |
| Task (REQUESTED, IN_PROGRESS, COMPLETED, CANCELLED) | `Task.status` (owner: Patient, CareTeam or Practitioner) |
| Consent decision state | `Consent` (active, rejected, inactive) |

Creates are idempotent: the server searches by identifier, then uses `If-None-Exist`. Updates use `If-Match`
version checks, and a conflict returns 409. The `carenexus.example` identifier systems are placeholders. Full mapping
and failure matrix: [fhir-integration.md](docs/architecture/fhir-integration.md).

## 15. API documentation

- Swagger UI: http://localhost:3000/api/docs
- OpenAPI JSON: `/api/docs/openapi.json`

Both are enabled by default outside production. The schemas are generated from the Joi schemas.

All endpoints are under `/api/v1`. Errors use one envelope:

```json
{ "statusCode": 400, "code": "VALIDATION_FAILED", "message": "…", "correlationId": "…", "details": [{ "path": "…", "type": "…" }] }
```

The health endpoints are `GET /api/v1/health` (liveness) and `GET /api/v1/health/readiness`.

## 16. Testing

```bash
npm run lint
```

```bash
npm run typecheck
```

```bash
npm test -w apps/api
```

```bash
TEST_DATABASE_URL=postgres://carenexus:carenexus_dev@localhost:5432/carenexus_test npm run test:e2e -w apps/api
```

```bash
npm test -w apps/web
```

```bash
npm run build
```

```bash
npm run check:forbidden
```

```bash
npm run spec:validate
```

- `npm test -w apps/api` runs the API unit tests.
- `test:e2e` runs the API integration tests (Supertest against real PostgreSQL). The test database is dropped and recreated.
- `npm test -w apps/web` runs the web tests (Vitest and RTL).
- `npm run spec:validate` runs `openspec validate --all --strict`.

The API integration tests cover:

- the authentication flow, sessions and CSRF;
- rate limiting;
- organization and patient isolation;
- onboarding transitions;
- consent withdrawal and policy;
- care plans, goals and tasks (against the Medplum `MockClient` test double);
- notifications;
- the audit trail;
- a log-redaction test that captures all logs during authentication flows.

## 17. Security notes

- Server-side sessions with HttpOnly cookies, CSRF protection, session rotation on login and immediate revocation.
- Argon2id password hashing, generic authentication errors, account lockout and rate limiting.
- One-time codes and tokens are stored only as keyed hashes.
- Central authorization, organization isolation and audited denials.
- Joi validation that rejects unknown fields.
- Helmet security headers, request size limits and restrictive CORS.
- Append-only audit and consent history.
- Logs are redacted and contain no PHI, credentials or FHIR payloads.

The full list is in [security.md](docs/architecture/security.md). **CareNexus is not HIPAA compliant.**

## 18. Docker

```bash
cp .env.example .env   # set POSTGRES_PASSWORD and the secrets
```

```bash
docker compose --profile dev up --build
```

Services:

- `postgres`
- `mailpit` (dev profile)
- `migrate` (runs migrations once)
- `api` on http://localhost:3000. It reaches Medplum at `http://medplum-server:8103/` on the Compose network
- `web` on http://localhost:8080 (nginx serving the SPA and proxying `/api`)
- `medplum-server` on http://localhost:8103, `medplum-app` on http://localhost:3100, plus `medplum-postgres` and
  `medplum-redis`, all from `docker-compose.medplum.yml` (included)

Before the first full-stack start, run `npm run medplum:up` and `npm run medplum:bootstrap -- --env-file .env`. All
ports bind to `127.0.0.1`.

> `docker compose config` was validated, but the images were **not built or run** in the development environment
> (no Docker daemon was available).

## 19. CI

`.github/workflows/ci.yml` runs these steps in order:

1. Forbidden-dependency check.
2. OpenSpec strict validation.
3. Lint and typecheck.
4. Unit tests.
5. Migration verification (up, revert all, up again).
6. API integration tests against a PostgreSQL service.
7. Web tests and builds.
8. `npm audit --omit=dev --audit-level=high`.

The `medplum-live` job runs only when the repository variable `MEDPLUM_LIVE_TESTS=true` and the Medplum secrets are configured.

## 20. Troubleshooting

| Symptom | Fix |
|---|---|
| `Invalid environment configuration` on startup | The message lists the variable names and rules that failed; values are never printed. Compare with `.env.example` |
| `403 CSRF_INVALID` | Call `GET /api/v1/auth/csrf` with the session cookie first and send the token in the `X-CSRF-Token` header |
| Logged out after a page refresh | The cookie has `Path=/api`, so the SPA must reach the API through the same origin (the Vite proxy or nginx). Check `FRONTEND_URL` and, behind HTTPS, `COOKIE_SECURE=true` |
| `429` on login | The authentication rate limit was hit. Wait a minute or raise `RATE_LIMIT_AUTH_PER_MINUTE` locally |
| Care-plan pages show "clinical data service unavailable" | `MEDPLUM_MODE=disabled`, or Medplum is unreachable. Check `/api/v1/health/readiness` and the System health page |
| Readiness shows `fhir: degraded` | Local Medplum is not running or the credentials are stale. Run `npm run medplum:up`, then `npm run medplum:bootstrap -- --env-file apps/api/.env`, and restart the API. Logs: `docker compose -f docker-compose.medplum.yml logs medplum-server` |
| FHIR sync events FAILED from before Medplum was enabled | Retry them from Admin → System health |
| FHIR sync stuck | Admin → System health shows failed outbox events with their error class. Retry after fixing the configuration |
| No verification email | With `EMAIL_PROVIDER=smtp`, check Mailpit at http://localhost:8025. With `preview`, use `/api/v1/dev/mail` (development only) |
| Seed fails | Run `npm run migration:run -w apps/api` first. The seed refuses `NODE_ENV=production` |
| e2e tests fail to connect | Create the `carenexus_test` database (or set `TEST_DATABASE_URL`). The role needs permission to drop and create its schema |

## 21. Known limitations

- **Not verified here:**
  - Docker image builds and runtime for `api` and `web` (only the Medplum services were run).
  - Real SMTP delivery.
- **FHIR consistency:**
  - Synchronous FHIR writes can leave an orphan resource after a timeout. Identifier-based reconciliation is not automated.
  - A Goal or Task can lack its CarePlan reference if the follow-up plan update fails.
- **Performance:**
  - The patient list and care-plan pages read FHIR resources in parallel, one per item; there is no `_include` or batching.
  - Directory search uses the PostgreSQL display-name projection.
  - The web bundle is a single ~950 kB chunk (no code splitting).
- **Scale:**
  - The rate limiter is in-memory, per process.
  - The outbox gives at-least-once delivery with idempotent handlers. It is not exactly-once.
- **Missing features:**
  - No scheduled due-date reminders.
  - Administrators may activate onboarding through the API, but the admin UI has no onboarding queue (activation is done in the coordinator portal).
- **Consent and access:**
  - When an organization has no published document of the required type, the consent policy allows the operation (`NOT_APPLICABLE`).
  - Reading existing clinical data is not consent-gated (continuity of care). Both choices need legal review.
  - The patient navigation shows clinical pages before activation; they render empty or unavailable states.
- **Identifiers and audit:**
  - FHIR identifier systems use the placeholder domain `carenexus.example`.
  - The audit table is append-only through a trigger but is not tamper-proof against database superusers.

## 22. Production readiness gaps

These are needed before any real use, as part of a broader compliance programme:

- **Legal and agreements:**
  - BAAs with the hosting, Medplum and email providers.
  - A risk analysis.
  - Legal review of consent texts and policy.
- **Infrastructure:**
  - Managed PostgreSQL with encryption at rest, backups, point-in-time recovery and tested restores.
  - TLS everywhere and secret management (vault/KMS) instead of `.env` files.
  - A distributed rate limiter and session store sizing.
  - Horizontal-scaling review of the outbox worker.
- **Security operations:**
  - Tamper-evident audit storage (hash chain or WORM export), log shipping, monitoring, alerting and incident response.
  - MFA for staff and periodic access reviews.
  - Penetration test and threat model.
  - Dependency and container scanning.
- **Data handling:**
  - FHIR reconciliation jobs.
  - An owned identifier namespace.
  - Data retention and deletion policies.
  - Patient access, export and amendment workflows.
- **Product:**
  - Proxy and guardian access.
  - Multi-organization patients.
  - Scheduled reminders.
  - Accessibility audit with assistive-technology users.
