# Security and Compliance Posture

## Implemented controls

- Server-side sessions, HttpOnly cookies, CSRF tokens, session rotation and immediate revocation.
- Argon2id, generic auth errors, lockout, per-route rate limiting, OTP/token hashing and expiry.
- Central authorization with organization isolation (404 for foreign resources), resource-level scopes, admin
  separation from clinical data, audited denials.
- Joi validation of every body/query/param with unknown-field rejection (no mass assignment); explicit field mapping.
- Helmet headers (strict CSP for the API, HSTS in production), 100 kB JSON limit, CORS restricted to `FRONTEND_URL`,
  `x-powered-by` disabled, sanitised error envelope with correlation ids.
- Medplum credentials only on the server; integration errors carry no payloads.
- Consent policy enforcement for clinical writes and optional communications.
- Append-only audit events, consent decisions and published consent versions (database triggers).
- Structured logging with redaction and an automated leak test.
- Production configuration checks: secure cookies, HTTPS frontend, ≥48-char session secret, no placeholder secrets,
  no development mail preview, Swagger off by default.
- Dependency hygiene: forbidden-dependency check, `npm audit --omit=dev --audit-level=high` in CI (currently 0
  production vulnerabilities; 8 low-severity advisories in dev-only Jest tooling).

## CareNexus is not HIPAA compliant

A secure POC is not a compliant system. Outstanding items include (non-exhaustive):

- Business Associate Agreements (hosting, Medplum, email provider), risk analysis, policies and workforce training.
- Encryption at rest and key management for PostgreSQL and backups; TLS termination and certificate management.
- Backup, disaster recovery and tested restore procedures; retention and disposal schedules.
- Tamper-evident audit storage, log shipping, monitoring/alerting, intrusion detection, incident response.
- Access reviews, break-glass procedures, automatic logoff policy review, MFA for staff.
- Distributed rate limiting (current limiter is per process, in memory).
- Penetration testing and a formal threat model.
- Legal review of consent texts, consent policy assumptions and lawful basis per jurisdiction.
- Patient right-of-access/amendment workflows and accounting of disclosures.

## Known limitations

- Medplum live tests not executed here (no credentials); Docker images not built here (no Docker daemon).
- No identifier-based reconciliation job for orphaned FHIR resources after timeouts.
- No scheduled due-date task reminders (would need a due-date projection).
- Patient directory search runs on the PostgreSQL projection (`ILIKE`), not FHIR search.
- The web bundle is a single ~950 kB chunk (no route-level code splitting yet).
- Single-organization working context per session in the UI (switchable from the user menu).
