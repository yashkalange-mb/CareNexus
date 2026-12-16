# medplum-fhir-integration Specification

## Purpose
Connects CareNexus to a Medplum FHIR R4 server as the system of record for interoperable clinical resources, with
server-side credentials, idempotent writes, honest failure reporting and reliable delivery of follow-up operations.

## Requirements

### Requirement: Server-side Medplum authentication
The API SHALL authenticate to Medplum with OAuth2 client credentials configured only on the server. No Medplum
credential or access token SHALL be exposed by any API response, log line or frontend configuration.

#### Scenario: Credentials stay server-side
- **WHEN** any API response or log line is produced while the integration is enabled
- **THEN** it contains neither the Medplum client secret nor a Medplum access token

### Requirement: Integration-disabled mode is explicit
When `MEDPLUM_MODE=disabled`, FHIR-backed operations SHALL fail with `503 INTEGRATION_DISABLED` and readiness SHALL
report `fhir: disabled`. The system SHALL NOT fabricate FHIR resources or report them as created.

#### Scenario: Clinical write while disabled
- **WHEN** an authorized clinician creates a care plan while the integration is disabled
- **THEN** the API responds 503 `INTEGRATION_DISABLED` and nothing is reported as created

#### Scenario: Readiness while disabled
- **WHEN** readiness is requested with the integration disabled
- **THEN** the response includes `checks.fhir: disabled` and overall readiness depends only on the database

### Requirement: Idempotent patient creation
Creating the FHIR Patient for a CareNexus patient SHALL be idempotent: the Patient carries a CareNexus business
identifier, and repeating the operation (including after a timeout) SHALL return the existing resource instead of
creating a duplicate. The FHIR id and version SHALL be recorded in PostgreSQL.

#### Scenario: Retried creation
- **WHEN** patient creation is executed twice for the same CareNexus patient
- **THEN** exactly one FHIR Patient with that identifier exists and the stored mapping references it

### Requirement: Versioned updates
Updates to FHIR resources SHALL use optimistic concurrency (`If-Match` with the last known version). A version
conflict SHALL be reported as `409 CONFLICT` and SHALL NOT overwrite the newer version.

#### Scenario: Concurrent modification
- **WHEN** a resource is updated with a stale version
- **THEN** the API responds 409 `CONFLICT` and the remote resource keeps the newer content

### Requirement: Failure translation without leakage
Medplum failures SHALL map to stable error codes: unavailable, timeout, rate-limited and 5xx responses →
`503 INTEGRATION_UNAVAILABLE`; not found → 404; version conflict → 409; invalid resource, authentication or
authorization failures of the integration itself → `502 INTEGRATION_ERROR`. Responses and logs SHALL NOT include FHIR
resource payloads or OperationOutcome diagnostics.

#### Scenario: Medplum timeout
- **WHEN** a Medplum request exceeds the configured timeout
- **THEN** the API responds 503 `INTEGRATION_UNAVAILABLE` and records a failed integration operation with error class `timeout`

### Requirement: Reliable follow-up operations through an outbox
Remote operations that follow a committed local change SHALL be recorded in an outbox in the same database
transaction. A worker SHALL deliver them with exponential backoff for transient failures, mark permanent failures
`FAILED` without further automatic retries, and never silently drop them.

#### Scenario: Transient failure then success
- **WHEN** the first delivery attempt fails with a retryable error and a later attempt succeeds
- **THEN** the event ends `SUCCEEDED` with two recorded attempts and the mapping is stored once

#### Scenario: Permanent failure
- **WHEN** delivery fails with a non-retryable error
- **THEN** the event becomes `FAILED`, is visible to administrators, and is not retried until an administrator requests it

### Requirement: Integration health reporting
Administrators SHALL be able to view FHIR integration status, outbox counts by state and recent failed operations
(type, error class, time — no payloads) for their organization, and retry failed outbox events.

#### Scenario: Non-administrator access
- **WHEN** a clinician requests the integration health endpoint
- **THEN** the API responds 403 `FORBIDDEN`
