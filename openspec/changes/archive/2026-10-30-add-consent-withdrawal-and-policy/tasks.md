# Tasks

## 1. Policy

- [x] 1.1 ConsentPolicyService with operation map; verify unit tests (accepted, withdrawn, re-consent, not applicable, unrelated operation)
- [x] 1.2 Enforce `clinical.write` in care-plan writes; verify e2e CONSENT_REQUIRED after withdrawal and patient completion unaffected

## 2. Documents and decisions

- [x] 2.1 Admin document create/draft/edit/publish/list endpoints with audit; verify e2e publication retires previous version, edit-after-publish 409, coordinator 403
- [x] 2.2 Withdrawal endpoint and staff consent history endpoint; verify e2e history preserved, isolation
- [x] 2.3 Re-consent re-evaluation of waiting onboarding cases; verify e2e READY → CONSENT_PENDING

## 3. FHIR

- [x] 3.1 FHIR Consent service and outbox handler; verify e2e with MockClient (active → inactive on withdrawal)

## 4. Web

- [x] 4.1 Patient Consent & Privacy page (status, accept/decline/withdraw, history), staff consent tab, admin consent document management; verify Vitest tests for consent interactions
