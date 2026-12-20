import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface DescriptionItem {
  label: string;
  value: ReactNode;
  /** Spans the full width in a multi-column list. */
  wide?: boolean;
}

/** Label/value pairs. Missing values render as a muted "Not provided", never as blank, null or undefined. */
export function DescriptionList({
  items,
  columns = 2,
  className,
}: {
  items: DescriptionItem[];
  columns?: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <dl
      className={cn(
        'grid gap-x-8 gap-y-4 text-sm',
        columns === 2 && 'sm:grid-cols-2',
        columns === 3 && 'sm:grid-cols-2 lg:grid-cols-3',
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className={cn('min-w-0', item.wide && 'sm:col-span-full')}>
          <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 font-medium break-words">
            {item.value === undefined || item.value === null || item.value === '' ? (
              <span className="font-normal text-subtle-foreground">Not provided</span>
            ) : (
              item.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
