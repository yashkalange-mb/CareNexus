import type { LucideIcon } from 'lucide-react';
import { ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Skeleton } from '@/components/ui/skeleton';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * One real, current count. Links to the list it summarizes when one exists. `attention` highlights non-zero values
 * that need action; zero stays calm. No trends are shown because the API exposes no history.
 */
export function MetricCard({
  label,
  value,
  icon: Icon,
  to,
  hint,
  attention = false,
  loading = false,
  className,
}: {
  label: string;
  value: number | undefined;
  icon?: LucideIcon;
  to?: string;
  hint?: ReactNode;
  attention?: boolean;
  loading?: boolean;
  className?: string;
}) {
  const flagged = attention && (value ?? 0) > 0;
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        {Icon && (
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg',
              flagged ? 'bg-warning-soft text-warning' : 'bg-surface-muted text-muted-foreground',
            )}
            aria-hidden
          >
            <Icon className="size-4" />
          </span>
        )}
      </div>
      {loading || value === undefined ? (
        <Skeleton className="mt-2 h-8 w-16" />
      ) : (
        <p className="type-metric mt-1 flex items-center gap-2">
          {formatNumber(value)}
          {flagged && (
            <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium tracking-normal text-warning">
              Needs attention
            </span>
          )}
        </p>
      )}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      {to && (
        <ArrowUpRight
          className="absolute right-3 bottom-3 size-4 text-subtle-foreground opacity-0 transition-opacity group-hover:opacity-100"
          aria-hidden
        />
      )}
    </>
  );
  const shell = cn('group relative block rounded-xl border bg-card p-4 shadow-xs sm:p-5', className);
  return to ? (
    <Link
      to={to}
      className={cn(shell, 'transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-sm')}
    >
      {body}
    </Link>
  ) : (
    <div className={shell}>{body}</div>
  );
}
