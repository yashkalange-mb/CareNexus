# Design

## Context

Empty repository; Node 22, PostgreSQL 16 available locally; Docker daemon not available in the authoring sandbox
(Compose is authored and statically validated, runtime verification happens on developer machines / CI).

## Goals / Non-Goals

**Goals:** a modular monolith skeleton that later capabilities plug into without restructuring; reproducible local and
CI runs; safe defaults (validation, redaction, headers) from day one.

**Non-Goals:** production deployment, horizontal scaling, external log shipping.

## Decisions

- **NestJS 11, not 12**: NestJS 12 ships as ESM-only; Jest (mandated for API tests) cannot load it on Node 22
  without experimental VM-module flags. NestJS 11 is CommonJS, still maintained, and supported by every Nest
  ecosystem package used here. Revisit when the toolchain moves to Node 24 (native `require(esm)` in Jest).
- **Scoped npm overrides** pin patched `multer` (pulled in by `@nestjs/platform-express`, unused: no uploads) and
  `js-yaml` (pulled in by `@nestjs/swagger`) so `npm audit --omit=dev` is clean.
- **npm workspaces** over pnpm/turborepo: zero extra tooling; two packages do not need a task graph.
- **NestJS on Express** (not Fastify): `express-session` + `connect-pg-simple` is the most established server-session
  stack and is needed by the identity capability.
- **Joi everywhere** for validation: one `JoiValidationPipe` used per-route with explicit schemas
  (`abortEarly:false`, `allowUnknown:false`, `convert:true` for query/params only). Swagger documentation is supplied
  with explicit `@ApiBody`/`@ApiResponse` schemas (generated from Joi descriptions via a small helper), because the
  Swagger plugin's DTO introspection depends on class-validator, which is excluded.
- **Config**: `@nestjs/config` with a Joi `validationSchema`; a second, production-only refinement asserts secret
  strength and forbidden dev flags. Failure prints variable names only.
- **TypeORM 1.x DataSource** shared by Nest (`TypeOrmModule.forRootAsync`) and the CLI (`src/database/data-source.ts`),
  `synchronize:false`, `migrationsRun:false`; migrations are hand-written and reviewed. DB query logging disabled
  (parameters may contain PHI).
- **Logging**: `nestjs-pino` with `pino-http` customised to log method, route, status, duration, correlation ID only.
  Redaction list is defence-in-depth; the primary control is never serialising bodies or user objects.
- **Errors**: global `AllExceptionsFilter` mapping `HttpException` → envelope, everything else → 500 `INTERNAL_ERROR`.
- **Health**: hand-rolled controller (a DB `SELECT 1` with timeout plus Medplum status provider) — `@nestjs/terminus`
  output includes error details we would have to strip, so it adds little.
- **Frontend**: Vite + React 19 + Tailwind v4 + shadcn/ui components (copied into `src/components/ui`), dev proxy
  `/api → http://localhost:3000` so cookies stay same-origin.

## Risks / Trade-offs

- [TypeORM CLI forces query logging during `migration:*` commands] → migrations carry no PHI; application runtime
  logs errors only.

- [Pinning newest majors (Nest 12, TypeORM 1.x, Vite 8)] → lockfile committed, CI runs `npm ci`.
- [Docker runtime unverified in sandbox] → documented; CI exercises the same commands without Docker.
- [Redaction cannot catch every PHI value] → bodies are never logged; tests assert absence of known secrets.

## Migration Plan

Fresh project: `npm ci && npm run -w apps/api migration:run`. Rollback via `migration:revert`.
