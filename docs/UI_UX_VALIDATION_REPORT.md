# CareNexus UI/UX validation report

This report covers the validation of the UI/UX redesign on branch `feat/carenexus-ui-ux-transformation`. All checks
ran on 2026-12-20 against the local stack:
- API on `:3000`
- Vite dev server on `:5173`
- PostgreSQL 17
- local Medplum 5.2

Every account used was a seeded synthetic one. The route-by-route findings and statuses are in
[UI_UX_AUDIT.md](UI_UX_AUDIT.md).

Labels used below: **Verified** means it was implemented and exercised. **Not verified** means it was implemented
but not separately exercised. **Not executed** is stated explicitly wherever it applies.

## 1. Automated checks

| Command | Result |
|---|---|
| `npm run typecheck` (API `tsc`, web `tsc -b`) | ✅ pass |
| `npm run lint` (`eslint apps`) | ✅ pass, no warnings |
| `npm run check:forbidden` | ✅ "No forbidden dependencies found" |
| `npm run build` (API `nest build`, web `tsc -b && vite build`) | ✅ pass |
| `npm test -w apps/web` (Vitest) | ✅ **92 / 92** tests, 13 files. 42 tests are new. |
| `npm test -w apps/api` (Jest unit) | ✅ **117 / 117** tests, 14 suites |
| `npm run test:e2e` (API integration, disposable `carenexus_test` DB) | ⚠️ **101 / 102**. See §1.1. |
| `npm run test:medplum-live -w apps/api` (live local Medplum) | ✅ **2 / 2** |

No existing test was removed or weakened. Two assertions were updated because the UI text they matched changed, and
one component label was renamed to keep an existing query unambiguous. Each still checks the same behaviour:

| Test | Old assertion | New assertion |
|---|---|---|
| Onboarding | `Step 4 of 8` | `Step 3 of 7` plus `Part 2 of 3: Contact & preferences`. The stage model now matches the server's states 1:1. |
| Patients | `Page 1 of 3 · 41 total` | `Page 1 of 3` plus `Showing 1–20 of 41` |
| Auth | (no change to the test) | The password-requirements list was relabelled so `getByLabelText(/^Password/)` stays unambiguous. |

### 1.1 Failing API e2e test (pre-existing, not caused by this work)

The failing test is in `notifications-dashboards.e2e-spec.ts`: *"retries a transient SMTP failure, records both
attempts, and never sends twice"*.
- **What fails.** It expects a `FAILED (smtp_421)` attempt followed by `SENT`, but only `SENT` is recorded.
- **Why it is not from this work.** This branch changes no file under `apps/api` (`git status apps/api` is clean),
  and the test covers backend email retry. It is most likely related to the earlier "Make Resend the default email
  provider" commit (`2c5705d`), but that was not investigated further, as backend changes were out of scope.

### 1.2 New tests

| File | Covers |
|---|---|
| `lib/ui-mappings.test.ts` | Every status vocabulary entry has a readable label, unknown codes are humanized, and empty or null values never render as text. `describeError` covers 400/401/403/404/409/422/429/500/503 plus `CONSENT_REQUIRED`, `INVALID_STATE_TRANSITION`, integration and network codes, and never leaks internals. Covers audit, outbox and error-class labels. |
| `features/clinical-logic.test.ts` | Overdue rules and due-date text. Task grouping (each task in exactly one group, in action order). `treatmentConsentBlock` mirrors the server rule (blocks on withdrawn, declined, not-decided and re-consent; not applicable without a published Treatment document). Onboarding stage mapping, the stopped state and who acts next. Activation prerequisites. |
| `components/components.test.tsx` | Password visibility toggle. Code input digits-only, length cap and formatted paste. Stepper text states. Data-table row expansion (`aria-expanded`). Error state for 403 (no server message, back link) and 503 (alert and retry). Theme provider persists only `carenexus.theme`. Role navigation never lists another portal. Command palette ranking and grouping, and scoping for a patient. |

## 2. Browser validation

The app was driven in Chrome through browser automation, signed in as each seeded role.

Screenshots: [`docs/assets/ui/after/`](assets/ui/after/). The earlier baseline is in
[`docs/assets/ui/before/`](assets/ui/before/).

| Area | Theme / width | Result |
|---|---|---|
| Sign-in, inline validation, registration | Light and dark, 1440 px | ✅ |
| Admin dashboard, users, audit (filters, expandable rows, denied filter), system health, consent documents | Dark and light, 1440 px | ✅ after fixes 1–3 below |
| Coordinator dashboard (pipeline), queue, identity-review workspace, patient workspace, care-team assignment dialog | Light, 1440 px | ✅ |
| Clinician dashboard, care-plan detail, add-task dialog, patient care-plans tab, consent-paused state | Light and dark, 1440 px | ✅ |
| Patient home, tasks, consent, withdrawal sheet, onboarding (information and consent stages) | Dark and light, 500 px window, 1440 px | ✅ after fixes 4–7 below |
| Command palette (Ctrl+K, filtering, arrow keys) | Dark | ✅ after fix 8 |
| Layout sweep at **320, 375 and 390 px**: all 9 patient routes, account security, plan detail, no-access, not-found | — | ✅ No horizontal overflow, after fixes 5–6 |

Chrome cannot make its window narrower than 500 px. The 320, 375 and 390 px checks therefore rendered each route in
a same-origin iframe of that width, then measured `scrollWidth` and every element's right edge.

### Defects found in the browser and fixed

| # | Defect | Fix |
|---|---|---|
| 1 | Audit log rendered every row's metadata expanded | `DataTable` now has a per-row disclosure button (`aria-expanded`, named per event) |
| 2 | Users filter bar wrapped into two rows at desktop width | `FilterBar` takes the available toolbar width |
| 3 | Outbox table showed "Fhir consent sync" (fallback label) | Labels added for `fhir.consent.sync` and `notification.email` |
| 4 | Patient bottom bar read "tasks", "care plans" in lowercase | `shortLabel()` keeps sentence case |
| 5 | Dashboard consent list overflowed at 320 px | `min-w-0` on the row |
| 6 | Account-security card overflowed at 320 px (long email or workspace text) | Constrained grid tracks; `Card` is `min-w-0` by default |
| 7 | On phones the 7-step vertical stepper pushed the onboarding form below the fold | Compact mobile stepper: segmented bar, "Next: …" and "All steps" disclosure |
| 8 | Command palette logged duplicate React keys; arrow-key order could differ from what was shown | Results are grouped once and numbered in display order |
| 9 | Access-denied page had no way out | `ErrorState` / `ForbiddenState` take a "Back to …" link (patient, care plan and onboarding case pages) |
| 10 | Patient task buttons were 32 px tall on phones | 44 px on phones, compact from `sm` up |
| 11 | Pasting a formatted code ("123 456") into the verification field kept only "123 45" (native `maxLength` truncated before digits were filtered). Found by a new unit test. | Native `maxLength` removed; the handler filters and caps |

The browser console showed no errors after these fixes.

## 3. Workflow validation

| Workflow | Status | Evidence |
|---|---|---|
| **A. Onboarding.** Patient journey screens, coordinator review workspace, activation checklist, assignment dialog. | Partly verified | Screens verified for each stage with seeded patients (Emery: information; Drew: consent; Blair: review). Transitions were **not** performed in the browser, to keep the seeded demo state intact. The transitions are covered by API e2e (`onboarding.e2e-spec.ts`) and web tests (`onboarding.test.tsx`). |
| **B. Clinical care.** Plan view, add goal and task dialogs, patient start/complete. | Partly verified | Plan detail, dialogs and patient task actions verified visually. Creation and completion were **not** submitted in the browser. They are covered by `care-plans.e2e-spec.ts` and `care-plans.test.tsx`. |
| **C. Consent enforcement.** | ✅ Verified live | 1. Alex withdrew Treatment consent through the UI (mobile sheet). 2. The clinician saw the "Clinical changes are paused" banner, with plan, goal and task actions and task menus disabled. 3. A direct `POST /care-plans/:id/tasks` returned **409 `CONSENT_REQUIRED`** while `GET` returned 200. 4. Alex re-accepted and the clinician's actions were re-enabled. The seed state is restored. |
| **D. Unauthorized access.** | ✅ Verified live | `clinician2` → `GET /patients/:id` and `GET /care-plans/:id` returned **403** with no data. The UI shows the no-access state. Audit shows *Access denied* (`deny:no-matching-role-or-relationship`) and *Blocked by consent policy* (`TREATMENT:WITHDRAWN`). |
| **E. Administration.** Users, audit filters, system health, consent documents. | ✅ Verified (views and filters) | Outbox retry was not exercised: there were no failed events. Organizations and notification-delivery pages are **not verified** in the browser. |
| **F. Medplum degradation.** | **Not executed live** | Stopping the running Medplum containers would have disrupted the user's environment. Covered instead by unit tests (503/integration codes render "unavailable" with retry, never an empty state) and by the API e2e suite, which runs with `MEDPLUM_MODE=disabled`. |
| **G. Responsive and theme.** | ✅ Verified | Light and dark across all four portals; mobile layouts and the 320–390 px sweep for the patient portal; the command palette worked from the keyboard. Staff portals were checked at 1440 px. Tablet (768–1024 px) was **not** separately inspected. |

## 4. Security and privacy regression checks

| Check | Result |
|---|---|
| Session cookie readable from JavaScript | No: `document.cookie` is empty (HttpOnly) |
| Browser storage | `localStorage` holds only `carenexus.theme`; `sessionStorage` is empty |
| Clinician access to an unassigned patient | 403 at the API; no-access state in the UI; audited |
| Administrator access to clinical endpoints (`/care-plans/:id`, `/patients/:id/care-plans`) | 403 |
| Clinician access to admin endpoints | 403 (400 when `organizationId` is missing, from request validation) |
| Treatment consent withdrawn → clinician write | 409 `CONSENT_REQUIRED`; reads still allowed; audited |
| Cross-user data on account switch | None observed. Data lives only in mounted page state, which logout unmounts. |
| Direct browser-to-Medplum traffic | None. All FHIR access goes through `/api/v1`. |
| Toasts and notifications | Contain no patient names or identifiers |
| Backend changes | None (`apps/api` untouched) |
| Dependencies | None added or removed; `check:forbidden` passes |

## 5. Accessibility

**Implemented:**
- skip link and one `<h1>` per page
- text status everywhere (never colour alone)
- labelled icon buttons
- `aria-describedby` errors
- Radix focus trapping and restoration
- listbox semantics in the command palette
- `aria-expanded` row toggles
- stepper states announced in text
- reduced-motion support
- AA contrast for all token pairs (scripted check)
- 320 px reflow

**Not done:**
- No automated axe scan was run.
- No screen-reader session (NVDA, VoiceOver) was performed.
- Keyboard-only navigation was spot-checked in the command palette and dialogs, not across every page.

These manual checks remain before any claim of WCAG 2.2 AA conformance.

## 6. Performance

| Metric | Before (`ecff750`) | After |
|---|---|---|
| Entry JavaScript | 952.7 kB (289.1 kB gzip), single bundle | 459.6 kB (143.9 kB gzip) |
| Route chunks | none | ~86 lazily loaded chunks, most 1–20 kB |
| CSS | 64.8 kB (11.1 kB gzip) | 87.3 kB (15.1 kB gzip), including the dark theme |
| Web fonts | none loaded (declared Inter, never fetched) | none: local Inter if installed, otherwise system UI |

The remaining entry chunk is mostly `react-dom`, the shell's Radix primitives and the form libraries used by the
sign-in page. No runtime profiling (Lighthouse, Web Vitals) was run.

## 7. Known issues and limitations

- **Invitations.** The list API supports only `page` and `pageSize`, so the invitations page has no search or
  status filters. Adding them needs an API change.
- **Notification center.** Notifications show what the API provides (list, unread, mark read). There is no
  real-time push.
- **Playwright.** No browser E2E suite exists. Installing Playwright would download browsers; this was not done.
  Browser validation in this report was done with Chrome automation and is not repeatable in CI.
- **Coverage gaps.** Tablet widths, staff-portal mobile layouts, organizations and notification-delivery pages, and
  outbox retry with real failures were not inspected in the browser.
- **Staff touch targets.** Staff portal controls are 32–36 px tall, below the 44 px touch guideline. This is
  acceptable for pointer-first staff use and should be revisited if staff use tablets.
- **Unauthenticated unknown URLs.** These redirect to sign-in rather than show the 404 page. This is existing guard
  behaviour, and it does not reveal which routes exist.
- **Failing e2e test.** One pre-existing API e2e failure (§1.1).
