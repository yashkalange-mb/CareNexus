# CareNexus frontend architecture

`apps/web` is a React 19 single-page app built with Vite 8 and TypeScript in strict mode. It talks only to the
CareNexus NestJS API under `/api/v1`. The browser never talks to Medplum: all FHIR access goes through the API,
which holds the Medplum client credentials.

The visual system is documented separately in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). The server-side rules the UI
reflects are in [architecture/](architecture/).

## 1. Directory layout

```
apps/web/src
├── app/
│   ├── config/navigation.ts      role → grouped navigation, breadcrumbs, labels, bottom-nav set
│   ├── layouts/app-shell.tsx     sidebar, top bar, mobile drawer, bottom nav, command palette, <main>
│   ├── providers/                auth (session) and theme contexts
│   └── router/                   router, guards, lazy route table, not-found and route-error pages
├── components/
│   ├── ui/                       shadcn primitives restyled with design tokens
│   ├── common/                   page header, section, metric, status badge, stepper, timeline, …
│   ├── data/                     data table, filter bar, pagination
│   ├── feedback/                 loading / empty / error states, error boundary, integration banner
│   ├── forms/                    form field, password + code inputs, confirm and reason dialogs, search
│   └── navigation/               sidebar, command palette, theme/user menus, notifications, bottom nav
├── features/<domain>/            pages and feature components: auth, onboarding, consent, care-plans,
│                                 care-team, patients, dashboard, invitations, notifications, admin, account
├── hooks/                        data hooks built on use-async-resource
├── lib/                          status + label vocabularies, error mapping, formatting, preferences, validation
├── services/                     typed API clients (one per backend module) and ApiError
├── types/                        API contract types
└── tests/                        render helpers and setup
```

Each feature owns its pages. Shared, domain-free UI lives in `components/`. Domain vocabulary (statuses, labels,
error messages) lives in `lib/` so every portal says the same thing in the same words.

## 2. Routing and code splitting

- `router.tsx` defines the public routes (sign-in, registration, verification, password recovery, invitation
  acceptance) and one authenticated branch rendered inside `AppShell`.
- `portal-routes.tsx` defines `/patient`, `/clinician`, `/coordinator` and `/admin`. Each is wrapped in
  `RequireRole`.
- **Route-level code splitting.** Every page loads through `lazyNamed()` (`router/lazy.ts`). A patient never
  downloads the administrator portal, and the sign-in page does not pull in the portal code.
  - Before: one 953 kB entry bundle (289 kB gzipped).
  - After: a 460 kB entry chunk (144 kB gzipped) plus about 85 on-demand chunks. Most are 1–20 kB.
- **Suspense fallbacks.** The shell's `<Suspense>` shows a layout-matched skeleton inside the page area, so the
  navigation stays put. Public pages use a full-page loader.
- **Error containment.**
  - The root route's `errorElement` (`RouteErrorPage`) handles routing and render failures.
  - An `ErrorBoundary` keyed on the pathname wraps the page area, so one broken page does not break navigation.
- **Guards are for navigation only.** They hide what a role cannot use, and the API authorizes every request
  independently. A direct URL to another role's page shows the no-access state, and the API refuses the data
  (verified; see the validation report).

## 3. State management

There is no global client-state library, by design.

| State | Where | Persistence |
|---|---|---|
| Session user, memberships, active organization | `AuthProvider` (React context) | None. Rebuilt from `GET /auth/me` on load. |
| CSRF token | Module variable in `services/api-client.ts` | Memory only |
| Server data | Component state through `useAsyncResource` and feature hooks | Memory only, per mounted page |
| URL-addressable view state | `useSearchParams`: queue filter and search, audit filters, patient tab, notification tab | URL |
| Theme, sidebar collapsed | `lib/preferences.ts` | `localStorage`, non-sensitive keys only |

`useAsyncResource` passes an `AbortSignal` to every request. It aborts on unmount or on a parameter change, ignores
late responses, and exposes `{data, error, loading, refresh, setData}`. It is deliberately not a cache: each hook
instance owns its data.

**No clinical data is cached across pages or persisted.** Logging out clears the auth context. That unmounts the
shell, and every page's data goes with it. Signing in as someone else therefore cannot show the previous user's
records. This was checked in the browser by switching between seeded accounts.

## 4. API integration

- `services/api-client.ts` is one Axios instance.
  - Base URL `/api/v1`, `withCredentials`.
  - Fetches the CSRF token once and adds `X-CSRF-Token` to mutating requests.
  - Normalizes every failure into an `ApiError(status, code, message, correlationId, details)`.
  - On a 401 it notifies the auth provider, which shows the session-expired sign-in.
- Service modules (`auth`, `onboarding`, `consent`, `care-plan`, `patient`, `dashboard`, `notification`, `admin`,
  `health`) are thin, typed wrappers. Types in `types/` mirror the API contracts.
- **List pages use server-side search, filtering and pagination** wherever the API supports it: patients, users,
  audit events, the onboarding queue, care plans and notifications. The UI never downloads an unrestricted dataset
  to filter it locally.
  - Exception: the invitations list endpoint accepts only `page` and `pageSize`, so that page has no filters (see
    known limitations).
- In development, Vite proxies `/api` to the API, so the session cookie stays same-origin.

## 5. Error handling

`lib/errors.ts → describeError()` is the only place that turns a failure into words. It branches on the API's stable
error codes first, then on the HTTP status:

| Input | Kind | What the user sees |
|---|---|---|
| `CONSENT_REQUIRED` (409) | consent-required | "Patient consent required". Reads still work. |
| `CONFLICT` (409, stale FHIR version) | conflict | Conflict banner with "Reload latest version"; nothing is overwritten |
| `INVALID_STATE_TRANSITION` | invalid-state | "This action is no longer available", plus refresh |
| `INTEGRATION_*`, 502/503/504 | service-unavailable | "Clinical records are temporarily unavailable", plus retry. Never shown as empty. |
| 400 / 422 | validation | Field errors (`details`), or the server's generic message |
| 401 | unauthenticated | Sign-in |
| 403 | forbidden | Permission explanation and a way back |
| 404 | not-found | "Not available". The wording does not confirm that the record exists. |
| 429 / `RATE_LIMITED` | rate-limited | Wait-and-retry guidance |
| network | network | Connection guidance, plus retry |
| anything else | unexpected | Generic message and reference ID |

Raw exception text, stack traces, SQL, FHIR OperationOutcomes and internal paths are never displayed. A non-`ApiError`
always becomes the generic message. `notifyError()` uses a stable toast ID, so repeated failures do not stack.
`ErrorState` renders the same mapping inline for page-level failures.

## 6. Consent-aware clinical UI

`features/consent/treatment-consent.tsx` mirrors the server rule in `apps/api/src/consent/consent-policy.service.ts`:
a clinician needs current TREATMENT consent before changing anything clinical. Where it applies:

- **Patient workspace and care-plan detail.** The UI loads the patient's consent status, shows a warning banner
  ("Clinical changes are paused") and disables plan, goal and task changes before the clinician tries them.
- **Server refusals.** If the server still refuses with 409 `CONSENT_REQUIRED` (for example, consent was withdrawn
  a moment ago), the UI explains the refusal and refreshes the consent status.
- **What stays the same.** Reads are unaffected, and patients can still start and complete their own tasks, exactly
  as the server allows.
- **Enforcement.** The server remains the enforcement point. The UI check only informs.

## 7. Theme management

`ThemeProvider` resolves `light | dark | system` and toggles the `dark` class on `<html>`. `public/theme-init.js`
applies the stored choice before first paint; it is an external file because the CSP forbids inline script. All
colours come from CSS variables (`index.css`), so every component, dialog and toast follows the theme. Sonner reads
the resolved theme.

## 8. Security considerations in the frontend

| Concern | Approach |
|---|---|
| Session | HttpOnly cookie set by the API. JavaScript never sees it (`document.cookie` is empty). |
| CSRF | Token kept in memory and sent on unsafe methods. |
| Browser storage | Only `carenexus.theme` and `carenexus.sidebar-collapsed`. No tokens, passwords, codes or patient data. |
| Account enumeration | Forgot-password and registration show the server's generic responses unchanged. |
| Notifications and toasts | Success and error toasts contain no patient names or identifiers. |
| Patient search | The command palette searches navigation only. Patient lists come from the API's scoped endpoints. |
| Audit metadata | The admin audit view redacts keys that look like contact, credential or content fields before display. |
| Medplum | No browser-to-Medplum calls and no Medplum credentials or tokens in the bundle. FHIR resources are inspected in the standalone Medplum admin app, outside CareNexus. |
| Content Security Policy | `default-src 'self'`. No inline scripts and no third-party fonts or scripts. |

## 9. Testing

- **Unit and integration tests** use Vitest, jsdom and Testing Library, in `*.test.ts(x)` next to the code.
  `tests/render.tsx` renders a route with stub auth, theme and tooltip providers.
- **Coverage includes:**
  - auth pages
  - onboarding
  - consent
  - care plans and tasks
  - dashboards
  - patient directory and care team
  - status and error mappings
  - clinical rules (overdue and grouping, consent block, activation requirements, onboarding stages)
  - components (password and code inputs, stepper, data-table expansion, error states, theme persistence)
  - command palette role scoping
- **Browser-level validation** was done against the running stack. See
  [UI_UX_VALIDATION_REPORT.md](UI_UX_VALIDATION_REPORT.md). No Playwright suite exists yet (see the
  recommendations there).
