import type { ReactNode } from 'react';
import { useId } from 'react';
import { cn } from '@/lib/utils';

/**
 * A titled region of a page. Renders an <h2> and labels the region with it. Set `card` to give it a surface; leave
 * it off for content that already has its own surfaces (tables, lists of cards).
 */
export function Section({
  title,
  description,
  actions,
  children,
  card = false,
  className,
  contentClassName,
  headingLevel = 2,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  card?: boolean;
  className?: string;
  contentClassName?: string;
  headingLevel?: 2 | 3;
}) {
  const id = useId();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section
      aria-labelledby={id}
      className={cn(card && 'rounded-xl border bg-card shadow-xs', 'flex min-w-0 flex-col', className)}
    >
      <div className={cn('flex flex-wrap items-start justify-between gap-x-4 gap-y-2', card ? 'px-5 pt-4 pb-3' : 'mb-3')}>
        <div className="min-w-0 space-y-0.5">
          <Heading id={id} className={headingLevel === 2 ? 'type-section' : 'type-card-title'}>
            {title}
          </Heading>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className={cn(card && 'px-5 pb-5', 'min-w-0', contentClassName)}>{children}</div>
    </section>
  );
}
