# monitoring-health Specification

## Purpose
Lets operators and orchestrators determine whether the API process is alive and whether it is ready to serve traffic,
without exposing configuration, credentials or infrastructure details.

## Requirements

### Requirement: Liveness endpoint
The API SHALL expose `GET /api/v1/health` without authentication, returning 200 with `{"status":"ok"}` whenever the
process can serve HTTP.

#### Scenario: Process alive
- **WHEN** an unauthenticated client calls `GET /api/v1/health`
- **THEN** the API responds 200 with status `ok`

### Requirement: Readiness endpoint
The API SHALL expose `GET /api/v1/health/readiness` without authentication, reporting `ready` only when the database is
reachable. It SHALL report the FHIR integration as `disabled`, `ok` or `degraded` without failing readiness.

#### Scenario: Database reachable
- **WHEN** the database answers a ping
- **THEN** readiness responds 200 with `status: ready` and `checks.database: up`

#### Scenario: Database unreachable
- **WHEN** the database cannot be reached
- **THEN** readiness responds 503 with `status: not_ready`

### Requirement: Health output reveals no sensitive details
Health responses SHALL NOT include hostnames, connection strings, credentials, versions of dependencies or error
messages from dependencies.

#### Scenario: Readiness failure details
- **WHEN** readiness fails because of a database error
- **THEN** the response body contains only check names and up/down states
