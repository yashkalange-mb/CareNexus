# Medplum / FHIR R4 Integration

## Components

- `MedplumGateway` — the only `MedplumClient` (`@medplum/core`). OAuth2 client credentials from server-side
  environment variables (auto-refreshed by the SDK), in-memory token storage, `MEDPLUM_TIMEOUT_MS` via
  `AbortSignal.timeout`, **SDK retries disabled** (`maxRetries: 0`) because the SDK would otherwise retry POSTs.
  `execute()` translates errors and writes an `integration_operations` row (operation, resource type/id, outcome,
  error class, HTTP status, duration, correlation id — never payloads).
- Resource services: `FhirPatientService`, `FhirCareTeamService` (Practitioner + CareTeam), `FhirCarePlanService`
  (CarePlan, Goal, Task), `FhirConsentService`.
- `MedplumHealthProbe` — readiness `fhir: disabled | ok | degraded` (cached 30 s; never fails readiness).

## Resource mapping

| CareNexus concept | FHIR R4 | Key fields |
|---|---|---|
| Activated patient | `Patient` | identifier `sid/patient\|<profileId>`, name, birthDate, gender, telecom (email, phone), communication.language |
| Staff member | `Practitioner` | identifier `sid/practitioner\|<userId>`, name only |
| Care team | `CareTeam` | identifier `sid/care-team\|<profileId>`, subject, participant.member (Practitioner), role.text |
| Care plan | `CarePlan` | status draft/active/on-hold/completed/revoked, intent `plan`, title, description, period, subject, author, careTeam, goal[], activity[].reference (Task) |
| Goal | `Goal` | lifecycleStatus, description.text, priority (goal-priority), target.dueDate, subject, expressedBy |
| Task | `Task` | status requested/in-progress/completed/cancelled, intent `plan`, description, priority, for, basedOn (CarePlan), owner (Patient / CareTeam / Practitioner), requester, restriction.period.end (due date) |
| Consent state | `Consent` | see [consent.md](consent.md) |

`carenexus.example` identifier systems are placeholders to replace with an owned domain.

## Writes and failure handling

```mermaid
sequenceDiagram
  participant S as Service
  participant DB as PostgreSQL
  participant O as Outbox worker
  participant M as Medplum
  Note over S,DB: Follow-up operations (Patient, CareTeam, Consent)
  S->>DB: BEGIN · local change · INSERT outbox_events · COMMIT
  O->>DB: claim due rows (FOR UPDATE SKIP LOCKED)
  O->>M: search by identifier → createResourceIfNoneExist / update
  alt success
    O->>DB: link SYNCED (id, version) · event SUCCEEDED
  else retryable (timeout, unavailable, 429, 5xx, dependency_pending)
    O->>DB: event PENDING, next_attempt_at = backoff (5 s … 15 min, ±20%)
  else permanent / attempts exhausted / disabled
    O->>DB: event FAILED (visible in System health, admin can retry)
  end
  Note over S,M: User-initiated clinical edits (care plans, goals, tasks) are synchronous
  S->>M: create (conditional) / update (If-Match: stored version)
  M-->>S: 409/412 → 409 CONFLICT, nothing overwritten
```

| Failure | API result | Retry |
|---|---|---|
| Integration disabled | 503 `INTEGRATION_DISABLED` | no (outbox event FAILED `disabled`; admin retry once enabled) |
| Timeout / network / 502-504 / 429 / other 5xx | 503 `INTEGRATION_UNAVAILABLE` | outbox: yes, with backoff |
| 401/403 from Medplum (our credentials) | 502 `INTEGRATION_ERROR` | no |
| 404/410 | 404 | no |
| 409/412 version conflict | 409 `CONFLICT` | no |
| 400/422 invalid resource | 502 `INTEGRATION_ERROR` | no |

Responses and logs never include FHIR payloads or OperationOutcome diagnostics.

## Distributed-operation limitations

- A PostgreSQL transaction cannot include a Medplum write. Follow-up writes use the transactional outbox
  (at-least-once; handlers are idempotent via identifiers and resource links).
- Synchronous care-plan writes insert a local reference first and delete it if Medplum rejects the call. If a
  **timeout** occurs after Medplum committed, an orphan resource (findable by its CareNexus identifier) can remain;
  automated identifier-based reconciliation is a documented gap.
- Goal/Task creation is followed by a CarePlan update to reference it; if that second write fails the Goal/Task
  exists and is listed (local reference kept) but the CarePlan lacks the reference until the next successful plan update.

## Integration-disabled mode

`MEDPLUM_MODE=disabled`: no network calls; FHIR-backed endpoints return 503; the UI shows a persistent banner and
"clinical data service unavailable" states; onboarding/consent/care-team continue to work; activation records a
FAILED `fhir.patient.ensure` event (draft demographics are retained until a later successful sync).

## Verification status

- Unit/API tests use `@medplum/mock` `MockClient` as a clearly labelled in-memory **test double**. It supports
  create/read/update with `If-Match` but not identifier search or `If-None-Exist`.
- `apps/api/test/medplum.live-spec.ts` exercises a real Medplum project (`npm run test:medplum-live -w apps/api`,
  CI job `medplum-live` behind `vars.MEDPLUM_LIVE_TESTS == 'true'`). It passes against the local, self-hosted
  Medplum 5.2.12 server (`docker-compose.medplum.yml`, credentials from `npm run medplum:bootstrap`).
