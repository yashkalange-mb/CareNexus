import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatNumber } from '@/lib/format';

/** Server-side pagination control. Shows the visible range and total so users always know where they are. */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  disabled,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav
      className="flex flex-col gap-2 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between"
      aria-label="Pagination"
    >
      <span className="tabular">
        Showing {formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}
      </span>
      {pageCount > 1 && (
        <div className="flex items-center gap-2">
          <span className="tabular">
            Page {page} of {pageCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || disabled}
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeft aria-hidden /> Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pageCount || disabled}
            onClick={() => onPageChange(page + 1)}
          >
            Next <ChevronRight aria-hidden />
          </Button>
        </div>
      )}
    </nav>
  );
}
