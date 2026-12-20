import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface Crumb {
  label: string;
  to?: string;
}

export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  if (!items.length) return null;
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        {items.map((c, i) => (
          <li key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-1">
            {c.to ? (
              <Link to={c.to} className="truncate rounded-sm transition-colors hover:text-foreground">
                {c.label}
              </Link>
            ) : (
              <span aria-current="page" className="truncate text-foreground">
                {c.label}
              </span>
            )}
            {i < items.length - 1 && <ChevronRight className="size-3.5 shrink-0 text-subtle-foreground" aria-hidden />}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Page title block. One per page; renders the page's only <h1>. */
export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
  eyebrow,
  meta,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  breadcrumbs?: Crumb[];
  /** Small label above the title (e.g. a date or context). */
  eyebrow?: ReactNode;
  /** Inline metadata under the title (badges, identifiers). */
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('mb-6 flex flex-col gap-4 sm:mb-8 md:flex-row md:items-end md:justify-between', className)}>
      <div className="min-w-0 space-y-1.5">
        {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} className="mb-2" />}
        {eyebrow && <p className="text-sm text-muted-foreground">{eyebrow}</p>}
        <h1 className="type-page-title break-words">{title}</h1>
        {description && <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
        {meta && <div className="flex flex-wrap items-center gap-2 pt-1">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
