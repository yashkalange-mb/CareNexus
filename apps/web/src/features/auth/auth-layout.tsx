import { CalendarCheck2, FileLock2, UsersRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Brand } from '@/components/common/brand';
import { ThemeMenu } from '@/components/navigation/theme-menu';

const POINTS = [
  { icon: CalendarCheck2, title: 'Your plan, in one place', text: 'Care plans, goals and tasks shared by your care team.' },
  { icon: UsersRound, title: 'A team that stays connected', text: 'Coordinators and clinicians work from the same record.' },
  { icon: FileLock2, title: 'You decide what you agree to', text: 'Every consent is versioned, recorded and can be withdrawn.' },
];

/**
 * Public / authentication layout. Brand panel on large screens, single focused column everywhere else.
 * Renders the page's <h1>.
 */
export function AuthLayout({
  title,
  description,
  children,
  footer,
  icon,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Optional status icon above the title (e.g. for confirmation states). */
  icon?: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden overflow-hidden border-r bg-surface-muted lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_40rem_at_-10%_-20%,color-mix(in_srgb,var(--primary)_14%,transparent),transparent_60%),radial-gradient(40rem_30rem_at_110%_120%,color-mix(in_srgb,var(--chart-2)_12%,transparent),transparent_60%)]"
        />
        <Brand tagline className="relative" />
        <div className="relative max-w-md space-y-8">
          <div className="space-y-3">
            <p className="type-overline text-primary">CareNexus</p>
            <p className="type-display text-balance">Connected patients. Coordinated care.</p>
            <p className="text-muted-foreground">
              A shared space for patients and their care teams — from the first invitation to everyday care.
            </p>
          </div>
          <ul className="space-y-5">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3.5">
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card text-primary shadow-xs"
                  aria-hidden
                >
                  <Icon className="size-4" />
                </span>
                <span>
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block text-sm text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-muted-foreground">
          Demonstration environment. Synthetic data only — do not enter real patient information.
        </p>
      </aside>

      <main className="flex min-h-dvh flex-col">
        <div className="flex items-center justify-between px-5 py-4 sm:px-8">
          <Brand className="lg:invisible" />
          <ThemeMenu />
        </div>
        <div className="flex flex-1 items-start justify-center px-5 pt-4 pb-12 sm:items-center sm:px-8 sm:pt-0">
          <div className="w-full max-w-[26rem] animate-page-in">
            <div className="mb-7 space-y-2">
              {icon}
              <h1 className="type-page-title">{title}</h1>
              {description && <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>}
            </div>
            {children}
            {footer && <div className="mt-8 border-t pt-6 text-sm text-muted-foreground">{footer}</div>}
          </div>
        </div>
        <p className="px-5 pb-5 text-center text-xs text-muted-foreground lg:hidden">
          Demonstration environment · synthetic data only
        </p>
      </main>
    </div>
  );
}

export function AuthLink({ to, children, state }: { to: string; children: ReactNode; state?: unknown }) {
  return (
    <Link to={to} state={state} className="font-medium text-primary underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

/** Round status icon used above titles on confirmation and failure states. */
export function AuthStatusIcon({ tone, children }: { tone: 'success' | 'warning' | 'info'; children: ReactNode }) {
  const cls =
    tone === 'success'
      ? 'bg-success-soft text-success'
      : tone === 'warning'
        ? 'bg-warning-soft text-warning'
        : 'bg-primary-soft text-primary-soft-foreground';
  return (
    <span className={`mb-4 flex size-11 items-center justify-center rounded-full [&_svg]:size-5 ${cls}`} aria-hidden>
      {children}
    </span>
  );
}
