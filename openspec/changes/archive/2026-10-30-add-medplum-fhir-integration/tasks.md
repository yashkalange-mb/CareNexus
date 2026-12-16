# Tasks

## 1. Data model

- [x] 1.1 Migration for outbox_events, integration_operations, fhir_resource_links; verify migration run/revert

## 2. Medplum module

- [x] 2.1 Gateway (client-credentials, timeout, no SDK retries, disabled mode) and error translator; verify unit tests for each error class
- [x] 2.2 FHIR Patient service with identifier-based idempotent create, read and If-Match update; verify unit tests against MockClient (create twice → one resource, stale update → conflict)
- [x] 2.3 Readiness probe for FHIR; verify e2e readiness shows `fhir: disabled`

## 3. Outbox

- [x] 3.1 Outbox service, handler registry and worker with backoff and terminal failure; verify e2e tests for transient→success and permanent failure
- [x] 3.2 Admin integration-health and retry endpoints; verify e2e authorization (admin only) and retry behaviour

## 4. Live verification

- [x] 4.1 Live Medplum test suite gated on credentials; verify it is skipped (and reported as not executed) without credentials
