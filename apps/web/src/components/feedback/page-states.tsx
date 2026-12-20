import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  CloudOff,
  FileQuestion,
  Inbox,
  type LucideIcon,
  LockKeyhole,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { describeError, type ErrorKind } from '@/lib/errors';
import { cn } from '@/lib/utils';

export function FullPageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
      <span className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="size-4 animate-spin rounded-full border-2 border-border-strong border-t-primary" aria-hidden />
        {label}
      </span>
    </div>
  );
}

/** Generic list skeleton. Prefer a layout-matched skeleton where the layout is known. */
export function LoadingState({ rows = 3, label = 'Loading…' }: { rows?: number; label?: string }) {
  return (
    <div className="grid gap-2" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-14 w-full rounded-lg" style={{ opacity: 1 - i * 0.12 }} />
      ))}
    </div>
  );
}

/** Skeleton for a page with a header, a metric strip and content panels. */
export function DashboardSkeleton({ metrics = 4, label = 'Loading dashboard' }: { metrics?: number; label?: string }) {
  return (
    <div className="grid gap-6" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {metrics > 0 && (
        <div className={cn('grid gap-4 sm:grid-cols-2', metrics >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
          {Array.from({ length: metrics }, (_, i) => (
            <Skeleton key={i} className="h-[6.5rem] rounded-xl" />
          ))}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-64 rounded-xl lg:col-span-2" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}

/** Skeleton for detail pages: header block and two-column body. */
export function DetailSkeleton({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="grid gap-6" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className="space-y-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-xl lg:col-span-2" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}

function StateBox({
  icon: Icon,
  title,
  children,
  action,
  tone = 'neutral',
  compact = false,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  tone?: 'neutral' | 'warning' | 'danger';
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card/60 px-6 text-center',
        compact ? 'py-8' : 'py-12',
        className,
      )}
    >
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-full',
          tone === 'neutral' && 'bg-surface-muted text-muted-foreground',
          tone === 'warning' && 'bg-warning-soft text-warning',
          tone === 'danger' && 'bg-destructive-soft text-destructive',
        )}
        aria-hidden
      >
        <Icon className="size-5" />
      </span>
      <div className="space-y-1">
        <h3 className="font-semibold">{title}</h3>
        {children && <div className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">{children}</div>}
      </div>
      {action && <div className="mt-1 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** A genuinely empty dataset — never used for a failed request. */
export function EmptyState({
  title,
  description,
  action,
  icon = Inbox,
  compact,
  className,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
  compact?: boolean;
  className?: string;
}) {
  return (
    <StateBox icon={icon} title={title} action={action} compact={compact} className={className}>
      {description}
    </StateBox>
  );
}

/** A way back to a safe list when a record cannot be shown. */
export interface BackLink {
  to: string;
  label: string;
}

const backAction = (back?: BackLink) =>
  back ? (
    <Button asChild variant="outline" size="sm">
      <Link to={back.to}>
        <ArrowLeft aria-hidden /> {back.label}
      </Link>
    </Button>
  ) : undefined;

export function ForbiddenState({ description, back }: { description?: string; back?: BackLink }) {
  return (
    <StateBox icon={LockKeyhole} title="You don't have access to this" action={backAction(back)}>
      {description ?? 'Your role or care-team assignment does not allow viewing this information.'}
    </StateBox>
  );
}

const KIND_ICON: Partial<Record<ErrorKind, LucideIcon>> = {
  forbidden: LockKeyhole,
  'not-found': FileQuestion,
  'service-unavailable': CloudOff,
  network: WifiOff,
  'rate-limited': Clock,
  'consent-required': ShieldAlert,
};

/**
 * Renders the right state for any request failure: permission denied, not found (without confirming existence),
 * clinical service unavailable, rate limited, or a generic failure with a reference id. Never shows raw internals.
 */
export function ErrorState({
  error,
  onRetry,
  compact,
  back,
}: {
  error: unknown;
  onRetry?: () => void;
  compact?: boolean;
  /** Shown when the record is forbidden or unavailable, so the user is never stranded. */
  back?: BackLink;
}) {
  const d = describeError(error);
  if (d.kind === 'forbidden') return <ForbiddenState back={back} />;
  const retry =
    onRetry && (d.recovery === 'retry' || d.recovery === 'reload') ? (
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw aria-hidden /> Try again
      </Button>
    ) : d.recovery === 'sign-in' ? (
      <Button asChild size="sm">
        <Link to="/login">Sign in</Link>
      </Button>
    ) : d.kind === 'not-found' ? (
      backAction(back)
    ) : undefined;
  return (
    <div role="alert">
      <StateBox
        icon={KIND_ICON[d.kind] ?? AlertTriangle}
        title={d.title}
        action={retry}
        compact={compact}
        tone={d.kind === 'service-unavailable' || d.kind === 'rate-limited' ? 'warning' : 'neutral'}
      >
        {d.description}
        {d.correlationId && (
          <p className="mt-2 font-mono text-xs text-subtle-foreground">Reference: {d.correlationId}</p>
        )}
      </StateBox>
    </div>
  );
}
