import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface DistributionSegment {
  key: string;
  label: string;
  value: number;
  /** A Tailwind background class from the chart or status palette, e.g. `bg-chart-1`. */
  colorClass: string;
}

/**
 * Current-state composition of a whole (no history is implied). Renders a stacked bar plus a legend with exact
 * counts, and a visually hidden summary for screen readers. Zero totals render an explicit empty message.
 */
export function DistributionBar({
  segments,
  label,
  className,
  emptyMessage = 'Nothing to show yet.',
}: {
  segments: DistributionSegment[];
  label: string;
  className?: string;
  emptyMessage?: string;
}) {
  const total = segments.reduce((n, s) => n + s.value, 0);
  const summary = segments.map((s) => `${s.label}: ${s.value}`).join(', ');
  return (
    <figure className={cn('grid gap-3', className)}>
      <figcaption className="sr-only">
        {label}. {total === 0 ? emptyMessage : `${summary}. Total ${total}.`}
      </figcaption>
      {total === 0 ? (
        <>
          <div className="h-2 rounded-full bg-muted" aria-hidden />
          <p className="text-sm text-muted-foreground" aria-hidden>
            {emptyMessage}
          </p>
        </>
      ) : (
        <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
          {segments
            .filter((s) => s.value > 0)
            .map((s) => (
              <span
                key={s.key}
                className={cn('h-full first:rounded-l-full last:rounded-r-full', s.colorClass)}
                style={{ width: `${(s.value / total) * 100}%` }}
              />
            ))}
        </div>
      )}
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:flex sm:flex-wrap" aria-hidden>
        {segments.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span className={cn('size-2 shrink-0 rounded-full', s.colorClass)} />
            <span className="text-muted-foreground">{s.label}</span>
            <span className="font-medium tabular">{formatNumber(s.value)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
