# CareNexus UI/UX audit

Audit of the React/Vite frontend (`apps/web`) as it stood at commit `2c5705d`, done before the
`feat/carenexus-ui-ux-transformation` redesign. Each finding below comes from reading the source and from screenshots
of the running application with the seeded synthetic accounts. The "before" screenshots are in
[`docs/assets/ui/before/`](assets/ui/before/).

The status columns in the route matrix were updated after implementation; see
[UI_UX_VALIDATION_REPORT.md](UI_UX_VALIDATION_REPORT.md) for how each item was verified.

## 1. Summary

The frontend was technically sound. It used server-side pagination, an in-memory CSRF token, no web storage for
authentication, navigation guards backed by server authorization, and real API data on every dashboard. The
weaknesses were mostly in presentation, and a few of them affected meaning:

1. **Status labels were semantically wrong.** A single `StatusBadge` vocabulary, designed for onboarding and
   consent, was reused for care plans, tasks, audit outcomes and FHIR sync by mapping codes onto unrelated ones. As a
   result, an *on hold* care plan was shown as **"Withdrawn"**, a *completed* plan as **"Accepted"**, an
   *in-progress* task as **"Onboarding"**, an audit *denial* as **"Declined"**, and a FHIR record that had *not been
   created* as **"Pending"**. In a clinical product this is misleading information. It was the highest-priority
   finding.
2. **Raw technical values reached users.** Examples: `ok`, `up`, `female`, `EMAIL`, `en`, `on_hold`, outbox
   types such as `fhir.patient.create`, error classes such as `unavailable`, and lowercase enum fragments in the
   activity feed.
3. **There was no visual system beyond shadcn defaults.** The app declared `Inter` but never loaded it, had no dark
   theme (the toaster was hard-coded to light), wrapped every section in a bordered card, and gave every empty state
   the same inbox icon.
4. **The app shell was minimal.** It had a fixed sidebar with no grouping and no collapse, a top bar holding only
   the user menu, no breadcrumbs in the shell, no notification access, no theme control and no keyboard navigation
   palette. On mobile it showed the desktop sidebar inside a sheet.
5. **Workflows lacked guidance.** Onboarding mixed 8 macro- and sub-steps, and its label grid read in the wrong
   order. The patient dashboard had no "next step". Coordinator metrics all linked to the unfiltered queue. Nothing
   in the clinical workspace showed that a patient had withdrawn Treatment consent until a write failed.
6. **Consequential actions lacked confirmation.** Revoking or completing a care plan and activating a patient were
   single clicks.
7. **Existing API capabilities were not exposed.** The UI lacked the patient "start task" action, the user status
   filter, and the audit action and date-range filters with metadata detail, although the API supported all of them.
8. **Errors were handled generically.** A 409 caused by a stale FHIR version, a 409 `CONSENT_REQUIRED`, a 429 and
   a 503 all appeared as "Something went wrong" or as a raw toast.
9. **Performance.** The JavaScript was a single bundle with no route-level code splitting.

## 2. Evaluation criteria

Each route was assessed for visual hierarchy, typography, information architecture, navigation efficiency,
accessibility, responsiveness, consistency, feedback, error prevention, performance, healthcare usability, and
security/privacy implications.

## 3. Route-level audit matrix

Legend: **Impl.** ✅ implemented, ◐ partial. **Test**: U = covered by a unit or integration test; B = rendered and
inspected in a browser against the running stack with seeded accounts (a screenshot review, or the automated
320/375/390 px layout sweep for patient routes); — = implemented but not separately verified.

### Public and authentication

| Route | Role | Problems found | Improvements | Impl. | Test |
|---|---|---|---|---|---|
| `/login` | Anonymous | Single centered card, no password visibility toggle, "Verify email" link presented as an equal peer of "Forgot password", no brand presence | Split layout with brand panel, password visibility toggle, clear recovery links, session-expired notice kept | ✅ | U, B |
| `/register` | Anonymous | Password rules shown only as helper text, no live feedback | Live requirement checklist (mirrors the existing Joi rules), visibility toggle | ✅ | U, B |
| `/verify-email` | Anonymous | Plain text input for the code, no paste affordance | 6-slot code input on one real input (paste, autofill `one-time-code`, digits only) | ✅ | U |
| `/forgot-password` | Anonymous | Success shown as a bare alert | Dedicated "check your email" state with the server's generic (non-enumerating) message | ✅ | U |
| `/reset-password` | Anonymous | Incomplete link shown as a form error | Explicit "link incomplete or expired" state with recovery action | ✅ | U |
| `/invitations/accept` | Anonymous / invitee | Invalid invitation reused the generic layout; welcome text was dense | Invitation summary panel, clear "invitation unavailable" state | ✅ | — |
| `*` (not found) | Any | Minimal | Branded not-found state with a route home | ✅ | B |
| `/no-access` | Signed in, no membership | Card in a card | Friendly explanation state | ✅ | B |
| `/account/security` | Any signed-in user | Plain cards | Sectioned settings layout, password visibility, requirement checklist | ✅ | B |

### Patient portal

| Route | Problems found | Improvements | Impl. | Test |
|---|---|---|---|---|
| `/patient` (dashboard) | Metric cards showed `…` while loading; no single next action; plan and task lists repeated other pages | Greeting, a "next step" card derived from real task data, today and upcoming tasks with inline start/complete, care plan overview, care team summary, consent summary, recent updates | ✅ | U, B |
| `/patient` (onboarding) | 8 mixed steps; label grid read in the wrong order (`grid-cols-4`); no "who acts next" | 7-stage journey mapped 1:1 to server states, sub-steps for the information form, a "what happens next / who is responsible" panel, distinct rejected and cancelled states | ✅ | U, B |
| `/patient/care-plans` | Plan status mislabeled (see §1.1) | Correct plan status vocabulary, period, real task progress | ✅ | B |
| `/patient/care-plans/:id` | Status mislabeled; patient and clinician layouts identical | Patient-friendly summary, goals, tasks with start/complete | ✅ | B |
| `/patient/goals` | Raw lowercase status; flat list | Grouped by care plan, status badge, target date; no invented progress | ✅ | B |
| `/patient/tasks` | Only "to do / completed"; no start action | Overdue, due today, upcoming, in progress, no due date, completed; start + complete actions (API-supported) | ✅ | U, B |
| `/patient/care-team` | Generic stethoscope icon for everyone | Initial avatars, responsibility, since-date | ✅ | B |
| `/patient/consent` | Equal treatment of required and optional documents; withdrawal consequences generic; SHA-256 hash shown prominently | Summary of required and optional status, collapsible full text, neutral Accept/Decline for optional documents, explicit Treatment-withdrawal consequences, history | ✅ | U, B |
| `/patient/profile` | Two unrelated cards; raw FHIR error class shown | Identity header, read-only details with source note, editable preferences | ✅ | B |
| `/patient/notifications` | Plain list | Unread markers, mark read, open link | ✅ | B |

### Clinician portal

| Route | Problems found | Improvements | Impl. | Test |
|---|---|---|---|---|
| `/clinician` | Four equal cards; "needs attention" items not distinguished | KPI strip, a care-plan status distribution bar (real counts), attention list, activity timeline | ✅ | U, B |
| `/clinician/patients` | Acceptable table; care team as comma-joined text | Consistent table styling, avatar and name cell, filter bar with reset | ✅ | U |
| `/clinician/patients/:id` | Header showed only name, email and status; no consent visibility | Persistent patient context header (status, onboarding, care team, Treatment-consent state), consent restriction banner, tabs | ✅ | B |
| `/clinician/care-plans` | Card grid; status mislabeled | Status tabs, list rows with progress | ✅ | — |
| `/clinician/care-plans/:id` | No confirmation for revoke/complete; 409 conflicts shown as a raw toast; no consent warning | Confirmations, conflict-recovery banner with reload, consent-aware disabled write actions (server still enforces), structured goals and tasks | ✅ | U, B |
| `/clinician/onboarding` | Fine | Restyled table | ✅ | — |
| `/clinician/activity` | Flat list with lowercase enums | Timeline with readable labels | ✅ | — |

### Care coordinator portal

| Route | Problems found | Improvements | Impl. | Test |
|---|---|---|---|---|
| `/coordinator` | Six equal cards all linking to the unfiltered queue | Onboarding pipeline with stage counts linking to the filtered queue (URL `?filter=`), attention list, activity | ✅ | U, B |
| `/coordinator/onboarding` | Filter not addressable by URL | Filter and search synced to URL, pipeline-style tabs | ✅ | U, B |
| `/coordinator/onboarding/:id` | All decisions in the header; activation without confirmation; raw enum values (`female`, `EMAIL`) | Review workspace: submitted data with readable labels, activation-readiness checklist, timeline, decision panel with distinct approve, request-corrections and reject actions, activation confirmation | ✅ | B |
| `/coordinator/invitations` | Acceptable | Restyled table, revoke confirmation, expiry hint | ✅ | — |
| `/coordinator/patients`, `/:id` | As clinician | As clinician; coordinator can manage the care team | ✅ | B |
| `/coordinator/care-team` | Generic directory | Directory with an "unassigned" indicator | ✅ | B |

### Administrator portal

| Route | Problems found | Improvements | Impl. | Test |
|---|---|---|---|---|
| `/admin` | FHIR shown as raw `ok`; no grouping | System status panel (healthy/degraded/unavailable), role distribution bar, account status, attention items | ✅ | U, B |
| `/admin/users` | No status filter (API supports it) | Status filter, avatar cell, role badges, reset filters | ✅ | B |
| `/admin/organizations` | Raw slug | Organization rows with member breakdown | ✅ | — |
| `/admin/audit` | Outcome filter only; metadata never visible; "Declined" for denial | Action, outcome and date-range filters (existing API), expandable redacted metadata, correct outcome vocabulary | ✅ | B |
| `/admin/health` | Raw keys and values (`database up`) | Service tiles with clear states, outbox counts, failed events with safe retry feedback, last-checked time | ✅ | B |
| `/admin/consent-documents` | Version cards dense | Version history, preview, material-change warning before publishing | ✅ | B |
| `/admin/notifications` | Raw kinds | Readable labels | ✅ | — |
| `/admin/invitations` | As coordinator | As coordinator | ✅ | — |

## 4. Cross-cutting findings

| Area | Finding | Priority |
|---|---|---|
| Status semantics | Cross-domain status remapping produced misleading labels (§1.1) | **P0** |
| Raw values | Technical enums and error classes reached users (§1.2) | P0 |
| Consent awareness | Clinicians saw no indication of withdrawn Treatment consent before attempting writes | P0 |
| Error mapping | 409, 429 and 503 were not differentiated; duplicate toasts possible | P1 |
| Destructive actions | Plan revoke/complete and patient activation lacked confirmation | P1 |
| Theme | No dark mode; toaster forced to light | P1 |
| Navigation | No grouping, collapse, breadcrumbs, command palette, or notification access | P1 |
| Mobile | No patient bottom navigation; header carried no page context | P1 |
| Typography | Declared font not loaded; no type scale; tabular numerals used inconsistently | P2 |
| Cards | Cards nested inside cards (care team, onboarding) | P2 |
| Performance | No route-level code splitting | P2 |
| Accessibility | Several section titles were `div`s rather than headings; icon-only actions labelled; focus ring present (good); skip link present (good) | P2 |

## 5. What was already good and is preserved

- Authentication relies only on the HttpOnly session cookie. The CSRF token is held in memory and nothing is
  written to web storage.
- Route guards are documented as navigation-only. The API authorizes every request.
- Lists use server-side pagination and search. Clinicians receive only their assigned patients.
- Requests are aborted when the user leaves a page, and late responses are ignored.
- Integration-disabled and degraded modes are announced, and nothing is simulated.
- There is no mock data and no fabricated metrics.

## 6. Roadmap (as executed)

1. Design tokens (light/dark), theme provider, centralized status and error vocabularies.
2. Reusable components: page header, metric, status badge, empty/error/loading states, password and code inputs,
   stepper, timeline, description list, filter bar, confirm action, distribution bar.
3. Application shell: grouped collapsible sidebar, top bar with breadcrumbs, notification access, theme menu,
   command palette, mobile drawer and patient bottom navigation.
4. Authentication screens.
5. Patient, clinician, coordinator and administrator portals.
6. Route-level code splitting.
7. Tests, browser validation, documentation.
