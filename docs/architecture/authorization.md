# Authorization and Organization Isolation

Authentication answers *who*; authorization answers *what, on which resource*. Every protected endpoint decides on
the server through one `AuthorizationService` and the declarative table in `apps/api/src/authorization/policies.ts`.

```mermaid
flowchart LR
  R[Request] --> G[SessionAuthGuard<br/>actor = user + active memberships]
  G --> S[Domain service]
  S --> L[Load resource context<br/>organization · patient user · active care team]
  L --> D{AuthorizationService.decide}
  D -- "member of org? role allowed? scope satisfied?" --> OK[Proceed]
  D -- "no" --> X[403 + authorization.denied audit]
  L -- "resource in another organization" --> NF[404 (existence not revealed)]
```

## Scopes

- `organization` — any resource of an organization in which the actor holds the role.
- `self` — only the patient's own records.
- `careTeam` — only patients with an **active** assignment to the actor (from `care_team_assignments`, never from
  the FHIR CareTeam).

## Policy summary

| Action | PATIENT | CLINICIAN | COORDINATOR | ADMIN |
|---|---|---|---|---|
| Patient directory | — | careTeam | organization | — |
| Patient profile (read) | self | careTeam | organization | — |
| Patient profile (update) | self (phone, language, comms preference) | — | organization | — |
| Care team read / manage | self / — | careTeam / — | organization / organization | — / organization |
| Onboarding queue, identity review | — | — | organization | — |
| Onboarding case read | self | careTeam | organization | — |
| Activate / cancel onboarding | — | — | organization | organization |
| Invitations | — | — | organization | organization |
| Consent records read | self | careTeam | organization | — |
| Consent decisions | self | — | — | — |
| Consent document management | — | — | — | organization |
| Care plans read | self (non-draft) | careTeam | — | — |
| Care plans / goals / tasks write | — | careTeam (+ TREATMENT consent) | — | — |
| Complete task | self (own tasks, active plan) | careTeam | — | — |
| Users, memberships, audit, integration health, notification status | — | — | — | organization |

Administrators have **no** clinical permissions. Administrators cannot change their own status or roles.
Role changes and disablement revoke the target's sessions.

## Isolation tests

`apps/api/test/*.e2e-spec.ts` cover: patient A vs B (profile, care plan, task, consent), unassigned clinicians,
clinician self-assignment, clinicians of other organizations, coordinators on clinical endpoints and other
organizations, review bypass attempts, admin clinical access, admin self-escalation, audited role changes and
access loss when an assignment ends. `apps/api/src/authorization/authorization.service.spec.ts` holds the policy matrix.
