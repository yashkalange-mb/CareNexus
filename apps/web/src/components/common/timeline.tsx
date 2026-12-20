import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { StatusTone } from '@/lib/status';

export interface TimelineItem {
  id: string;
  title: ReactNode;
  meta?: ReactNode;
  body?: ReactNode;
  tone?: StatusTone;
  icon?: ReactNode;
}

const DOT: Record<StatusTone, string> = {
  neutral: 'bg-surface-muted text-muted-foreground ring-border',
  info: 'bg-info-soft text-info ring-info-border',
  success: 'bg-success-soft text-success ring-success-border',
  warning: 'bg-warning-soft text-warning ring-warning-border',
  danger: 'bg-destructive-soft text-destructive ring-destructive-border',
  primary: 'bg-primary-soft text-primary-soft-foreground ring-primary/30',
};

/** Vertical event history (newest first is the caller's choice). */
export function Timeline({ items, className }: { items: TimelineItem[]; className?: string }) {
  return (
    <ol className={cn('relative grid', className)}>
      {items.map((item, i) => (
        <li key={item.id} className="relative flex gap-3 pb-5 last:pb-0">
          {i < items.length - 1 && <span className="absolute top-7 bottom-0 left-[13px] w-px bg-border" aria-hidden />}
          <span
            className={cn(
              'relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full ring-1 [&_svg]:size-3.5',
              DOT[item.tone ?? 'neutral'],
            )}
            aria-hidden
          >
            {item.icon ?? <span className="size-1.5 rounded-full bg-current" />}
          </span>
          <div className="min-w-0 flex-1 pt-0.5 text-sm">
            <div className="font-medium">{item.title}</div>
            {item.meta && <div className="mt-0.5 text-xs text-muted-foreground">{item.meta}</div>}
            {item.body && <div className="mt-1.5 text-muted-foreground">{item.body}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}
