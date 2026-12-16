# application-foundation Specification

## Purpose
Defines the cross-cutting runtime guarantees of the CareNexus API: validated configuration, consistent API conventions,
safe error handling and privacy-preserving operational logging.

## Requirements

### Requirement: Configuration is validated at startup
The API SHALL validate all environment configuration at startup and SHALL refuse to start when required values are
missing or invalid. In production it SHALL NOT substitute development defaults for secrets or enable development-only
features such as the email preview.

#### Scenario: Missing session secret in production
- **WHEN** the API starts with `NODE_ENV=production` and no `SESSION_SECRET`
- **THEN** startup fails with a configuration error naming the missing variable but not any secret value

#### Scenario: Development mail preview requested in production
- **WHEN** the API starts with `NODE_ENV=production` and `DEV_MAIL_PREVIEW=true`
- **THEN** startup fails with a configuration error

### Requirement: Versioned API with consistent error envelope
All API routes SHALL be served under `/api/v1` and every error response SHALL use a consistent JSON envelope containing
a status code, a stable error code, a human-readable message and the request correlation ID, without stack traces or
internal exception details.

#### Scenario: Unknown route
- **WHEN** a client requests `GET /api/v1/does-not-exist`
- **THEN** the API responds 404 with the standard error envelope

#### Scenario: Unexpected server error
- **WHEN** a handler throws an unexpected exception
- **THEN** the API responds 500 with code `INTERNAL_ERROR` and no stack trace or exception message from the server

### Requirement: Request validation rejects unknown and invalid input
Request bodies, query parameters and path parameters SHALL be validated against explicit schemas. Unknown properties
SHALL be rejected on mutation endpoints and validation errors SHALL NOT echo submitted values.

#### Scenario: Unknown property submitted
- **WHEN** a client submits a body containing a property not defined by the endpoint schema
- **THEN** the API responds 400 with code `VALIDATION_FAILED` listing the offending field path but not its value

### Requirement: Request size limits and security headers
The API SHALL reject JSON bodies larger than the configured limit and SHALL send standard security headers on every
response.

#### Scenario: Oversized body
- **WHEN** a client sends a JSON body above the configured limit
- **THEN** the API responds 413 without processing the request

#### Scenario: Security headers present
- **WHEN** any API response is returned
- **THEN** it includes `X-Content-Type-Options: nosniff` and a restrictive `Content-Security-Policy`

### Requirement: Correlation identifiers
Every request SHALL be assigned a correlation ID (accepting a well-formed client-supplied `X-Correlation-Id`), returned
in the response header and attached to logs and audit events.

#### Scenario: Correlation ID echoed
- **WHEN** a client sends `X-Correlation-Id` containing a valid UUID
- **THEN** the response contains the same `X-Correlation-Id` header

#### Scenario: Malformed correlation ID replaced
- **WHEN** a client sends an `X-Correlation-Id` that is not a valid identifier
- **THEN** the server generates a new correlation ID instead of reusing the supplied value

### Requirement: Logs exclude secrets and PHI
Operational logs SHALL be structured and SHALL NOT contain passwords, OTPs, tokens, cookies, authorization headers,
client secrets, request or response bodies, or patient-identifying values.

#### Scenario: Login request logged
- **WHEN** a login request containing a password is processed
- **THEN** the emitted log lines contain neither the password nor the email address nor the session cookie
