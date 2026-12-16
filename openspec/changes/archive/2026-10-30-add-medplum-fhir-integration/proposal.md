# Proposal

## Why

Interoperable clinical resources (Patient, CarePlan, Goal, Task, CareTeam, Consent) must live in a FHIR R4 server
rather than in ad-hoc PostgreSQL columns. CareNexus needs a real, server-side Medplum integration with explicit
failure handling, because a PostgreSQL transaction cannot atomically include a remote FHIR write.

## What Changes

- A Medplum integration module using the official `@medplum/core` SDK with OAuth2 client-credentials authentication
  performed only by the API (credentials never reach the browser).
- Typed FHIR resource services, starting with Patient (idempotent create by business identifier, read, versioned update).
- Translation of Medplum/FHIR failures (connection, timeout, auth, not found, version conflict, invalid resource,
  rate limiting, server errors) into stable API error codes without leaking resource payloads.
- A transactional outbox and worker for remote operations that must follow a committed local change, with bounded
  exponential-backoff retries for transient failures, terminal failure states and administrator-triggered retry.
- An integration-operations log (no payloads) and FHIR status in readiness output and the admin integration-health API.
- An explicit integration-disabled mode for development without credentials: FHIR-backed features answer
  `503 INTEGRATION_DISABLED`; nothing is simulated.

Out of scope: hosting Medplum, Medplum bots/subscriptions, bulk import, terminology services.

## Capabilities

### New Capabilities
- `medplum-fhir-integration`: authentication to Medplum, resource operations and mapping, failure translation, outbox delivery and reconciliation, integration health.

### Modified Capabilities

## Impact

New `medplum` and `outbox` API modules; migration adding `outbox_events`, `integration_operations`,
`fhir_resource_links`; readiness gains a `fhir` check; admin integration-health endpoints. Dependencies:
`@medplum/core`, `@medplum/fhirtypes`; dev: `@medplum/mock` (test double only).
