# Design

## Context

Medplum SDK 5.2 (`@medplum/core`): `MedplumClient` with `clientId`/`clientSecret` refreshes client-credentials tokens
automatically; by default it auto-retries 429/5xx responses for every method, including non-idempotent POSTs.
`@medplum/mock`'s `MockClient` honours `If-Match` but ignores `If-None-Exist`.

## Goals / Non-Goals

**Goals:** honest integration (no simulation), idempotent remote writes, visible failures, at-least-once delivery for
follow-up operations. **Non-Goals:** distributed transactions, change-data-capture from Medplum.

## Decisions

- **Gateway**: `MedplumGateway` builds one `MedplumClient` per process with `maxRetries: 0` (CareNexus owns retry
  policy), a fetch wrapper enforcing `MEDPLUM_TIMEOUT_MS` via `AbortSignal.timeout`, and in-memory token storage.
  `gateway.execute(operation, fn)` translates errors, measures duration and records an `integration_operations` row
  (operation, resource type/id, outcome, error class, HTTP status — never payloads). In disabled mode `execute`
  throws `IntegrationDisabledError` (503) before any network call.
- **Error translation**: `OperationOutcomeError` → `getStatus(outcome)`; `AbortError`/`TimeoutError` → `timeout`;
  network `TypeError` → `unavailable`. Each class has a `retryable` flag used by the outbox.
- **Identifiers & idempotency**: every resource CareNexus creates carries
  `identifier.system = https://fhir.carenexus.example/sid/<kind>` with the local UUID. Creation first searches by
  identifier, then calls `createResourceIfNoneExist` (atomic on a real Medplum server). A retry after a lost response
  therefore finds the existing resource. The `.example` namespace must be replaced by an owned domain in production.
- **Mapping**: `fhir_resource_links(local_type, local_id, resource_type, fhir_id, version_id, organization_id,
  patient_profile_id, sync_status, last_error_class)`; unique on `(local_type, local_id, resource_type)` and on
  `(resource_type, fhir_id)`. Only references and versions are stored — no clinical fields.
- **Outbox**: `outbox_events(type, aggregate_type, aggregate_id, payload jsonb, idempotency_key unique, status
  PENDING|PROCESSING|SUCCEEDED|FAILED, attempts, max_attempts, next_attempt_at, locked_at, last_error_class)`.
  Payloads hold identifiers only (never secrets or PHI). Claiming uses `FOR UPDATE SKIP LOCKED`; stale PROCESSING rows
  (>5 min) are reclaimed. Backoff: `min(15 min, 5 s × 2^(attempts-1))` + jitter; default 8 attempts. Handlers are
  registered by type (`OutboxHandlerRegistry`) and must be idempotent. Delivery is at-least-once.
- **Synchronous vs asynchronous**: user-initiated clinical edits (care plans, goals, tasks) call Medplum synchronously
  so the user sees the real outcome; follow-up propagation after a local commit (Patient creation on activation,
  CareTeam sync, Consent records) goes through the outbox.
- **Health**: `MedplumHealthProbe` (readiness `fhir`): `disabled`, or a cached (30 s) authenticated lightweight
  search → `ok`/`degraded`. Readiness never fails because of FHIR.
- **Testing**: unit tests inject `MockClient` (clearly a test double). `MockClient` honours `If-Match` but neither
  indexes `identifier` for search nor honours `If-None-Exist`, so identifier idempotency is unit-tested by asserting
  the exact search and conditional-create calls, and verified end-to-end only by the live suite. `test/medplum.live-spec.ts` runs only when
  `MEDPLUM_CLIENT_ID`/`MEDPLUM_CLIENT_SECRET` are present and uses synthetic data.

## Risks / Trade-offs

- [Local commit succeeds, remote write keeps failing] → event becomes FAILED, visible on the admin page, retryable;
  mapping `sync_status=FAILED` shown on patient records.
- [Search-then-create race without If-None-Exist support] → real Medplum enforces `If-None-Exist` atomically.
- [Unverified against live Medplum in this environment] → reported explicitly; live suite provided.
