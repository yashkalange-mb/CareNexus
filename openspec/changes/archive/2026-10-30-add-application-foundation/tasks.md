# Tasks

## 1. Workspace and tooling

- [x] 1.1 Create npm workspaces, TypeScript strict configs, ESLint + Prettier; verify `npm run typecheck` and `npm run lint` pass
- [x] 1.2 Add `.env.example` documenting every variable with safe placeholders; verify the API loads it in development

## 2. API foundation

- [x] 2.1 Joi environment validation with production refinements; verify unit tests for missing secret and forbidden dev flags
- [x] 2.2 Global prefix `/api/v1`, helmet, body limit, correlation-ID middleware, exception filter, Joi pipe; verify e2e tests for 404 envelope, 413, unknown property 400, correlation echo
- [x] 2.3 Pino logging with redaction; verify a test capturing log output contains no password, email or cookie
- [x] 2.4 TypeORM DataSource and initial migration; verify `migration:run` and `migration:revert` against local PostgreSQL
- [x] 2.5 Health and readiness endpoints; verify e2e tests for ready / not ready bodies
- [x] 2.6 Swagger at `/api/docs` outside production; verify the JSON document is served in development

## 3. Web foundation

- [x] 3.1 Vite React app with Tailwind, shadcn/ui primitives, router and Axios client; verify `npm run build -w apps/web` and a Vitest smoke test pass

## 4. Delivery

- [x] 4.1 Dockerfiles and docker-compose with health checks and DB-readiness dependency; verify `docker compose config` parses
- [x] 4.2 GitHub Actions workflow running typecheck, lint, tests (with PostgreSQL service), builds, OpenSpec validation and forbidden-dependency check; verify YAML parses and commands match package scripts

## Workflow follow-up

- Archive the change after verification.
