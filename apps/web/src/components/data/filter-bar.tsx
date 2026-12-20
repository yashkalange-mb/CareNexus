import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Search + filters row with an explicit "reset" when anything is active. */
export function FilterBar({
  children,
  active,
  onReset,
  className,
}: {
  children: ReactNode;
  /** Whether any filter differs from its default. */
  active?: boolean;
  onReset?: () => void;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-2 sm:flex-1 sm:flex-row sm:flex-wrap sm:items-center', className)}>
      {children}
      {active && onReset && (
        <Button variant="ghost" size="sm" onClick={onReset} className="self-start sm:self-auto">
          <X aria-hidden /> Reset filters
        </Button>
      )}
    </div>
  );
}
