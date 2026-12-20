import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Fragment, useState } from 'react';
import { EmptyState, ErrorState } from '@/components/feedback/page-states';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { ApiError } from '@/services/api-error';
import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';
import { Pagination } from './pagination';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Visually hide the header text (still read by screen readers), e.g. for an actions column. */
  srOnlyHeader?: boolean;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  loading: boolean;
  error?: ApiError;
  onRetry?: () => void;
  emptyTitle: string;
  emptyDescription?: string;
  emptyIcon?: LucideIcon;
  emptyAction?: ReactNode;
  toolbar?: ReactNode;
  /** Server-side pagination. */
  pagination?: { page: number; pageSize: number; total: number; onPageChange: (page: number) => void };
  caption?: string;
  /** Optional detail shown under a row when the user expands it (e.g. audit metadata). */
  expanded?: (row: T) => ReactNode | null;
  /** Accessible name for a row's expand toggle. */
  expandLabel?: (row: T) => string;
  /** Remove the outer surface when the table already sits inside a card. */
  bare?: boolean;
}

/** Table with consistent loading / empty / error states, sticky header and server-side pagination. */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  error,
  onRetry,
  emptyTitle,
  emptyDescription,
  emptyIcon,
  emptyAction,
  toolbar,
  pagination,
  caption,
  expanded,
  expandLabel = () => 'Details',
  bare = false,
}: DataTableProps<T>) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const colSpan = columns.length + (expanded ? 1 : 0);
  return (
    <div className="grid gap-3">
      {toolbar && <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">{toolbar}</div>}
      {error && !loading ? (
        <ErrorState error={error} onRetry={onRetry} compact />
      ) : loading && !rows ? (
        <div
          className={cn('overflow-hidden', !bare && 'rounded-xl border bg-card shadow-xs')}
          role="status"
          aria-live="polite"
        >
          <span className="sr-only">Loading {caption ?? 'rows'}…</span>
          <div className="h-10 border-b bg-surface-muted/70" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 border-b px-4 py-3.5 last:border-0">
              <Skeleton className="h-4 w-1/4" />
              <Skeleton className="h-4 w-1/6" />
              <Skeleton className="hidden h-4 w-1/5 sm:block" />
            </div>
          ))}
        </div>
      ) : !rows || rows.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          icon={emptyIcon}
          action={emptyAction}
          compact
        />
      ) : (
        <div
          className={cn(
            'overflow-hidden transition-opacity',
            !bare && 'rounded-xl border bg-card shadow-xs',
            loading && 'opacity-60',
          )}
          aria-busy={loading}
        >
          <Table>
            {caption && <caption className="sr-only">{caption}</caption>}
            <TableHeader className="sticky top-0 z-10">
              <TableRow className="hover:bg-transparent">
                {expanded && (
                  <TableHead className="w-10">
                    <span className="sr-only">Expand</span>
                  </TableHead>
                )}
                {columns.map((c) => (
                  <TableHead key={c.header} className={c.className}>
                    {c.srOnlyHeader ? <span className="sr-only">{c.header}</span> : c.header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const key = rowKey(row);
                const isOpen = open.has(key);
                const detail = isOpen ? expanded?.(row) : null;
                const detailId = `row-detail-${key}`;
                return (
                  <Fragment key={key}>
                    <TableRow data-state={isOpen ? 'open' : undefined}>
                      {expanded && (
                        <TableCell className="w-10 pr-0">
                          <button
                            type="button"
                            onClick={() => toggle(key)}
                            aria-expanded={isOpen}
                            aria-controls={isOpen ? detailId : undefined}
                            aria-label={`${isOpen ? 'Hide' : 'Show'} details: ${expandLabel(row)}`}
                            className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/35 focus-visible:outline-none"
                          >
                            <ChevronRight
                              aria-hidden
                              className={cn('size-4 transition-transform duration-150', isOpen && 'rotate-90')}
                            />
                          </button>
                        </TableCell>
                      )}
                      {columns.map((c) => (
                        <TableCell key={c.header} className={c.className}>
                          {c.cell(row)}
                        </TableCell>
                      ))}
                    </TableRow>
                    {detail && (
                      <TableRow id={detailId} className="bg-surface-muted/50 hover:bg-surface-muted/50">
                        <TableCell colSpan={colSpan}>{detail}</TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {pagination && !error && (
        <Pagination
          page={pagination.page}
          pageSize={pagination.pageSize}
          total={pagination.total}
          onPageChange={pagination.onPageChange}
          disabled={loading}
        />
      )}
    </div>
  );
}
