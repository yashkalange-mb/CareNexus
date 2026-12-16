# Proposal

## Why

CareNexus starts from an empty repository. Every later capability (identity, onboarding, care plans, consent, FHIR
integration) needs a runnable, validated, observable base: a NestJS API and React client that start reliably, fail fast
on bad configuration, expose health information safely, and are reproducible through Docker Compose and CI.

## What Changes

- npm-workspaces monorepo with `apps/api` (NestJS) and `apps/web` (React + Vite).
- Joi-validated environment configuration that refuses to start with missing or unsafe production settings.
- Versioned REST API under `/api/v1`, consistent error envelope, request size limits, security headers, correlation IDs.
- Structured Pino logging with redaction of secrets and PHI-bearing fields.
- PostgreSQL via TypeORM with reviewed migrations (`synchronize: false`).
- Liveness and readiness endpoints that reveal no configuration or credentials.
- Swagger/OpenAPI documentation (non-production by default).
- Docker Compose (PostgreSQL, API, web, optional Mailpit dev mail sink), Dockerfiles, `.env.example`.
- GitHub Actions CI: typecheck, lint, unit/API tests against PostgreSQL, builds, OpenSpec validation, forbidden-dependency check.

Out of scope: production infrastructure (TLS termination, secret stores, backups, HA), deployment pipelines.

## Capabilities

### New Capabilities
- `application-foundation`: configuration validation, API conventions (versioning, errors, limits, headers, correlation IDs), logging redaction.
- `monitoring-health`: liveness and readiness reporting for the API and its dependencies.

### Modified Capabilities

## Impact

New code in `apps/api`, `apps/web`, root tooling, `docker-compose.yml`, `.github/workflows/ci.yml`. New dependencies:
NestJS 11, TypeORM 1.x, pg, Joi, nestjs-pino/pino, helmet, @nestjs/swagger (without class-validator), React 19, Vite,
Tailwind, shadcn/ui, Axios, React Router, React Hook Form.
