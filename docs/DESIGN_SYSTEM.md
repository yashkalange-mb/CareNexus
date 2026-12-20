# CareNexus design system

This is the visual and interaction system for the CareNexus web app (`apps/web`). It extends the existing stack:
Tailwind CSS v4, shadcn/ui on Radix primitives, and lucide-react icons. It adds no new UI dependency.

- Source of truth for tokens: [`apps/web/src/index.css`](../apps/web/src/index.css)
- Status and label vocabularies: [`apps/web/src/lib/status.ts`](../apps/web/src/lib/status.ts),
  [`apps/web/src/lib/labels.ts`](../apps/web/src/lib/labels.ts)
- Components: [`apps/web/src/components/`](../apps/web/src/components/)

## 1. Principles

1. **Clarity is how we earn trust.** Every status uses words, not just colour. Every action names its effect.
   Nothing ambiguous reaches the screen.
2. **Show only real data.** No placeholder metrics, invented progress, fake history or simulated features.
   When data is unavailable, the UI says so. It never shows that state as empty.
3. **The server is the authority.** The UI explains rules early, such as consent restrictions and state-machine
   steps. The API still enforces them, and the UI never works around a refusal.
4. **Calm, not clinical.** We use neutral surfaces, one teal brand colour and restrained motion. We avoid medical
   clichés, heavy borders and cards nested in cards.
5. **Different portals, different densities.**
   - The patient portal is mobile-first, uses plain language and offers one next step.
   - The staff portals favour denser tables and keyboard reach.

## 2. Colour tokens

Tokens are CSS variables defined in `:root` (light) and `.dark` (dark). They are exposed to Tailwind through
`@theme inline`. Components use semantic utilities such as `bg-card`, `text-muted-foreground`, `bg-success-soft` and
`border-warning-border`. They never use raw hex values.

| Role | Token | Light | Dark |
|---|---|---|---|
| Page background | `--background` | `#f6f8fb` | `#0b1120` |
| Surface (cards) | `--card` | `#ffffff` | `#111827` |
| Elevated (popovers, dialogs) | `--elevated` / `--popover` | `#ffffff` | `#182233` |
| Muted surface | `--surface-muted` | `#f1f4f8` | `#151f2f` |
| Primary text | `--foreground` | `#17212b` | `#f1f5f9` |
| Secondary text | `--muted-foreground` | `#526171` | `#a3b1c4` |
| Tertiary text | `--subtle-foreground` | `#5c6b7f` | `#8696ab` |
| Border / strong border | `--border` / `--border-strong` | `#e3e8ef` / `#cbd5e1` | `#1f2b3d` / `#2c3a50` |
| Primary action | `--primary` | `#0f766e` | `#2bb3a3` |
| Primary hover | `--primary-hover` | `#115e59` | `#3cc7b6` |
| Primary tint | `--primary-soft` / `-foreground` | `#e7f5f3` / `#0b5f58` | `#0e2d2c` / `#6fe0d0` |
| Secondary accent | `--brand-indigo` | `#4f46e5` | `#a5b0fc` |
| Success | `--success` (+ `-soft`, `-border`) | `#15803d` | `#4ade80` |
| Warning | `--warning` (+ `-soft`, `-border`) | `#b45309` | `#fbbf24` |
| Error | `--destructive` (+ `-soft`, `-border`) | `#b91c1c` | `#f87171` |
| Information | `--info` (+ `-soft`, `-border`) | `#2563eb` | `#7cb0fb` |
| Focus ring | `--ring` | `#0f766e` | `#2bb3a3` |
| Charts | `--chart-1` … `--chart-6` | teal, indigo, sky, amber, rose, slate | lighter variants |
| Sidebar | `--sidebar*` | separate set so the navigation reads as its own plane | |

**Dark mode is designed, not inverted.**
- Surfaces step up in lightness for elevation: background, then card, then elevated.
- Semantic colours are lighter and less saturated so they stay readable on dark surfaces.
- Text on filled primary buttons switches to a dark ink (`#04201d`).

**Contrast.** Every text/background pair above was checked against WCAG 2.2 AA: 4.5:1 for body text, 3:1 for large
text and UI boundaries. One light-theme value, `--subtle-foreground`, was darkened to `#5c6b7f` to pass.

## 3. Typography

The font stack is Inter when it is installed locally, then the platform UI font.
- No web font is downloaded. The Content Security Policy is `default-src 'self'`, and the app makes no third-party
  requests.
- Inter character variants (`cv11`, `ss01`, `ss03`) apply when Inter is present.

| Utility | Use | Size / line / weight |
|---|---|---|
| `type-display` | Dashboard greeting | 28 / 36 / 600 |
| `type-page-title` | Page `<h1>` | 24 / 32 / 600 |
| `type-section` | Section `<h2>` | 16 / 24 / 600 |
| `type-card-title` | Card or panel heading | 14 / 20 / 600 |
| `type-overline` | Group labels ("Overdue · 2") | 11 / 16 / 600, uppercase, tracked |
| `type-metric` | Numeric statistics | 28 / 32 / 600, tabular |
| `tabular` | Dates, counts, IDs in tables | tabular numerals |

Body text is 14 px (`text-sm`) in staff portals. Patient-facing explanatory copy uses 15–16 px where it is the main
content. Headings use `text-wrap: balance`.

## 4. Spacing, layout and shape

- **Spacing** follows the Tailwind 4-px scale.
  - Page padding: `px-4 sm:px-6 lg:px-8`.
  - Section gaps: `gap-6` to `gap-8`.
  - Card padding: `px-5 py-5`.
  - Form field gaps: `gap-4`.
  - Table cells: `px-4 py-3`.
- **Content width.** The main column is capped at `max-w-7xl` and centred. Page descriptions are capped at
  `max-w-3xl` so line length stays readable.
- **Breakpoints**, Tailwind defaults:
  - `sm` 640: forms go two-column, dialogs centre.
  - `md` 768: the sidebar appears and the stepper goes horizontal.
  - `lg` 1024: side panels appear.
  - `xl` 1280.
- **Radius.** The base is `--radius` 0.5 rem.
  - Cards and panels use `rounded-xl`.
  - Inputs and buttons use `rounded-md`.
  - Pills are reserved for status badges.
- **Elevation.** Four shadow steps (`--shadow-xs` … `--shadow-lg`) share one tinted shadow colour.
  - Cards use `xs`.
  - Popovers use `md`.
  - Dialogs use `lg`.
- **Grid safety.** Grid and flex children that contain truncated text get `min-w-0`; single-column grids use
  `grid-cols-[minmax(0,1fr)]`. This prevents horizontal overflow at 320 px.

## 5. Icons

The app uses lucide-react only.
- **Sizes:** 16 px inline (`size-4`), 14 px inside small badges, 20 px in metric and empty-state tiles.
- **Stroke:** the default width of 2.
- **Decorative icons** carry `aria-hidden`.
- **Icon-only buttons** carry an `aria-label` that names the action and its object, for example
  `Change status of task "Walk for 20 minutes"`. In the collapsed sidebar they also get a tooltip.

## 6. Themes

`ThemeProvider` (`app/providers/theme-provider.tsx`) supports `light`, `dark` and `system`.
- **Storage.** The preference, and only the preference, is stored in `localStorage` under `carenexus.theme`. The
  sidebar state lives under `carenexus.sidebar-collapsed`.
- **No flash.** A tiny external script, `public/theme-init.js`, applies the class before React loads. It is external
  because the CSP forbids inline scripts.
- **Where to switch.** The theme menu in the top bar, the user menu and the command palette.

## 7. Components

### Primitives (`components/ui/`)

| Component | Notes |
|---|---|
| `Button` | Variants: `default`, `secondary`, `outline`, `soft`, `ghost`, `ghost-danger`, `destructive`, `link`. Sizes: `xs`, `sm`, `default`, `lg`, plus icon sizes. `loading` disables the button, sets `aria-busy` and swaps the icon for a spinner. |
| `Input`, `Textarea`, `Select`, `Checkbox`, `Label` | One field style (`inputBase`). `aria-invalid` turns the border and ring red. |
| `Dialog`, `AlertDialog`, `Sheet` | Below `sm` a dialog becomes a bottom sheet with stacked full-width actions. Focus is trapped and restored (Radix). |
| `DropdownMenu`, `Tooltip`, `Tabs`, `Progress`, `Skeleton`, `Table`, `Card`, `Alert`, `Sonner` | Themed through the same tokens. `Alert` variants: `info`, `success`, `warning`, `destructive`. |

### Common (`components/common/`)

| Component | Purpose |
|---|---|
| `PageHeader` | `<h1>` with description, eyebrow, meta row, breadcrumbs and actions. One per page. |
| `Section` | `<section>` with an `<h2>` and optional actions. It can be a card, or bare for content that is already a list. |
| `MetricCard` | Real count with label, icon, hint, optional link and "Needs attention" marker. Shows a skeleton while loading, never `…` or `0`. |
| `StatusBadge` / `Tag` | `StatusBadge domain="carePlan" status="ON_HOLD"`. The domain selects its own vocabulary, so labels are never borrowed across domains. A dot plus text means colour is never the only signal. |
| `Stepper` | Horizontal from `md`. On phones: a segmented bar, "Next: …", and an "All steps" disclosure. Each step state is in screen-reader text. |
| `Timeline` | Activity and history feeds. |
| `DescriptionList` | Label/value pairs. Missing values render as "Not provided", never `null`. |
| `DistributionBar` | Current-state proportion bar with a text legend of counts. Used instead of charts where no history exists. |
| `UserAvatar` | Initials avatar; colour derived from the name. |

### Data (`components/data/`)

| Component | Purpose |
|---|---|
| `DataTable` | Sticky header, server-side pagination, loading skeleton rows, empty and error states. Supports row details that expand from an accessible toggle (`aria-expanded`, named per row). |
| `FilterBar` | Search plus filters, with a "Reset filters" button whenever a filter is active. |
| `Pagination` | "Showing 21–40 of 87" and "Page 2 of 5". |

### Forms (`components/forms/`)

| Component | Purpose |
|---|---|
| `FormField` | Label, required marker or "(optional)", description, and an error linked with `aria-describedby`. |
| `PasswordInput` | Show/hide toggle (`aria-pressed`). The value never leaves form state. |
| `PasswordRequirements` | Live checklist that mirrors the server's Joi rule. It does not replace server validation. |
| `CodeInput` | Six visual slots over one real input. Supports paste ("123 456" works) and `autocomplete="one-time-code"`, and keeps digits only. |
| `SearchInput` | Debounced, with a clear button and an accessible label. |
| `ConfirmDialog`, `ReasonDialog` | Confirmation for consequential actions. Destructive variants use `destructive` styling. `ReasonDialog` records the reason the API requires. |

### Feedback (`components/feedback/`)

| Component | Purpose |
|---|---|
| `LoadingState`, `DashboardSkeleton`, `DetailSkeleton` | Skeletons shaped like the page, to avoid layout shift. |
| `EmptyState` | Genuinely empty data, with a contextual action only when the user may perform it. |
| `ErrorState` | Maps any failure through `describeError()`: forbidden, not-found (without confirming existence), conflict, rate-limited, service unavailable, network or unexpected. Offers retry or sign-in as appropriate and a "Back to …" link. Shows a reference ID, never internals. |
| `ForbiddenState`, `IntegrationBanner`, `FormError`, `ErrorBoundary` | Permission denial, clinical-service outage banner, form-level error summary, and render-error containment per route. |

### Navigation (`components/navigation/`)

| Component | Purpose |
|---|---|
| `SidebarNav` | Grouped role navigation. Collapsible, with tooltips when collapsed; the state persists as a preference. |
| `CommandPalette` | Ctrl/⌘+K. Offers only the active role's pages plus theme and account actions. There is deliberately no patient search. |
| `MobileBottomNav` | Patient portal only: four destinations plus "More". |
| `NotificationsButton`, `ThemeMenu`, `UserMenu` | Notification access, backed by the real notifications API and its unread count. |

## 8. Status vocabulary

`lib/status.ts` defines one vocabulary per domain. Each code maps to a label and a tone.

**Domains:** onboarding, identityReview, consent, consentDecision, carePlan, goal, task, patient, account,
invitation, delivery, auditOutcome, fhirSync, consentVersion, organization, outbox and service.

- An unknown code is humanized, so `ON_HOLD` becomes "On hold" and a raw enum never appears.
- Tones map to tokens:

  | Tone | Token |
  |---|---|
  | `success` | success |
  | `warning` | warning |
  | `danger` | destructive |
  | `info` | info |
  | `primary` | primary-soft |
  | `neutral` | muted |

`lib/labels.ts` holds plain-language labels for audit actions, outbox operations, FHIR resources, integration error
classes, readiness checks, languages, contact preferences and responsibilities.

## 9. Interaction patterns

- **Consequential actions** always confirm first and name the consequence. Examples: activate patient, revoke or
  complete a care plan, publish a consent version, end an assignment, disable an account, withdraw consent.
- **Optional consent** never nudges: "I agree" and "Decline" carry equal visual weight, and nothing is preselected.
- **Unsaved changes.** A dialog with a dirty form does not close on an outside click.
- **Duplicate submissions** are prevented by the button's `loading` state.
- **Feedback depth by significance.**
  - Toasts confirm routine actions.
  - Inline alerts explain restrictions: consent paused, draft plan, on-hold plan, version conflict.
  - Dedicated states cover journeys: onboarding stages, invitation unavailable.
- **Error toasts** use a stable ID, so a repeated failure updates one toast instead of stacking several.
- **Motion.**
  - 150–220 ms with an ease-out curve.
  - Used for the page entrance, dialog and sheet transitions, the sidebar width change and chevron rotation.
  - Everything is disabled under `prefers-reduced-motion`.

## 10. Accessibility checklist

- One `<h1>` per page, with sections as `<h2>`. A skip link moves focus to `<main>`.
- Visible focus: a 2 px ring and offset everywhere, and a 3 px ring on inputs and buttons.
- Every input has a label. Errors are announced and linked with `aria-describedby`.
- Status is always conveyed in text, with colour as reinforcement only.
- Touch targets:
  - The patient task actions (Start, Mark done) are 44 px tall on phones.
  - Bottom-navigation items are 56 px tall.
  - Staff controls use 32–36 px, because staff work mostly with a pointer. Raising these is listed as a follow-up
    in the validation report.
- Dialogs trap and restore focus. The command palette uses `role="listbox"` with `aria-activedescendant`.
- Content reflows at 320 px without horizontal scrolling. It was checked with an automated layout sweep at 320,
  375 and 390 px.
