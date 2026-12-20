import { ChevronRight, ClipboardList } from 'lucide-react';
import { Link } from 'react-router';
import { StatusBadge } from '@/components/common/status-badge';
import { formatPeriod, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CarePlanSummary } from '@/types/care-plans';
import { PlanProgress } from './progress-bar';

/** Care plans as full-width, clickable rows: reads well with one plan or many, on any screen size. */
export function CarePlanCards({
  plans,
  linkBase,
  showPatient,
  className,
}: {
  plans: CarePlanSummary[];
  linkBase: string;
  showPatient?: boolean;
  className?: string;
}) {
  return (
    <ul className={cn('grid gap-3', className)}>
      {plans.map((p) => (
        <li key={p.id}>
          <Link
            to={`${linkBase}/${p.id}`}
            className="group flex items-center gap-4 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:border-border-strong hover:bg-surface-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:p-5"
          >
            <span
              className="hidden size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground sm:flex"
              aria-hidden
            >
              <ClipboardList className="size-5" />
            </span>
            <div className="grid min-w-0 flex-1 gap-3 md:grid-cols-[minmax(0,1fr)_14rem] md:items-center md:gap-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-pretty group-hover:text-primary">{p.title}</p>
                  <StatusBadge domain="carePlan" status={p.status} size="sm" />
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {showPatient && <span className="font-medium text-foreground">{p.patientName} · </span>}
                  {formatPeriod(p.periodStart, p.periodEnd)}
                  <span className="hidden sm:inline"> · Updated {formatRelative(p.updatedAt)}</span>
                </p>
              </div>
              <PlanProgress completed={p.progress.completed} total={p.progress.total} />
            </div>
            <ChevronRight
              className="size-4 shrink-0 text-subtle-foreground transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
