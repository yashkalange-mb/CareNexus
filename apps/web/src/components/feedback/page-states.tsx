import { AlertTriangle, CloudOff, Inbox, Loader2, LockKeyhole, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ApiError } from '@/services/api-error';

export function FullPageLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
      <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export function LoadingState({ rows = 3, label = 'Loading…' }: { rows?: number; label?: string }) {
  return (
    <div className="grid gap-3" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );
}

function StateBox({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed bg-card px-6 py-10 text-center">
      <span className="text-muted-foreground" aria-hidden>
        {icon}
      </span>
      <h3 className="font-medium">{title}</h3>
      {children && <div className="max-w-md text-sm text-muted-foreground">{children}</div>}
      {action}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <StateBox icon={<Inbox className="size-8" />} title={title} action={action}>
      {description}
    </StateBox>
  );
}

export function ForbiddenState({ description }: { description?: string }) {
  return (
    <StateBox icon={<LockKeyhole className="size-8" />} title="You don't have access to this">
      {description ?? 'Your role or care-team assignment does not allow viewing this information.'}
    </StateBox>
  );
}

/** Renders the right state for an API error: permission denied, integration unavailable or generic failure. */
export function ErrorState({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  if (error.isForbidden) return <ForbiddenState />;
  if (error.isNotFound)
    return (
      <StateBox icon={<Inbox className="size-8" />} title="Not found">
        It may have been removed, or you may not have access.
      </StateBox>
    );
  const retry = onRetry && (
    <Button variant="outline" size="sm" onClick={onRetry}>
      <RefreshCw aria-hidden /> Try again
    </Button>
  );
  if (error.isIntegrationUnavailable) {
    return (
      <StateBox icon={<CloudOff className="size-8" />} title="Clinical data service unavailable" action={retry}>
        {error.message}
      </StateBox>
    );
  }
  return (
    <StateBox icon={<AlertTriangle className="size-8" />} title="Something went wrong" action={retry}>
      {error.message}
      {error.correlationId && <p className="mt-1 font-mono text-xs">Reference: {error.correlationId}</p>}
    </StateBox>
  );
}
