import { cn } from '@/lib/utils';
import { statusMeta, type StatusDomain, type StatusTone } from '@/lib/status';

export const TONE_CLASS: Record<StatusTone, { badge: string; dot: string }> = {
  neutral: { badge: 'bg-neutral-soft text-muted-foreground', dot: 'bg-subtle-foreground' },
  info: { badge: 'bg-info-soft text-info', dot: 'bg-info' },
  success: { badge: 'bg-success-soft text-success', dot: 'bg-success' },
  warning: { badge: 'bg-warning-soft text-warning', dot: 'bg-warning' },
  danger: { badge: 'bg-destructive-soft text-destructive', dot: 'bg-destructive' },
  primary: { badge: 'bg-primary-soft text-primary-soft-foreground', dot: 'bg-primary' },
};

/**
 * Status label for a specific domain. The text label is the primary signal; the dot and colour reinforce it, so the
 * state is never communicated by colour alone.
 */
export function StatusBadge({
  domain,
  status,
  className,
  size = 'default',
}: {
  domain: StatusDomain;
  status: string | null | undefined;
  className?: string;
  size?: 'default' | 'sm';
}) {
  const meta = statusMeta(domain, status);
  const tone = TONE_CLASS[meta.tone];
  return (
    <span
      data-slot="status-badge"
      data-tone={meta.tone}
      title={meta.hint}
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full font-medium whitespace-nowrap',
        size === 'sm' ? 'px-2 py-px text-[0.6875rem]' : 'px-2.5 py-0.5 text-xs',
        tone.badge,
        className,
      )}
    >
      <span className={cn('size-1.5 shrink-0 rounded-full', tone.dot)} aria-hidden />
      {meta.label}
    </span>
  );
}

/** Small neutral tag for non-status attributes (role, priority, "Required"). */
export function Tag({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: StatusTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium whitespace-nowrap [&_svg]:size-3',
        TONE_CLASS[tone].badge,
        className,
      )}
    >
      {children}
    </span>
  );
}
