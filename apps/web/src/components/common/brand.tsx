import { cn } from '@/lib/utils';

/** The CareNexus mark: two linked rings — connected patients, coordinated care. No medical clip-art. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8 shrink-0', className)} aria-hidden focusable="false">
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <circle cx="12.8" cy="16" r="5.6" fill="none" className="stroke-primary-foreground" strokeWidth="2.4" />
      <circle
        cx="19.2"
        cy="16"
        r="5.6"
        fill="none"
        className="stroke-primary-foreground"
        strokeOpacity="0.65"
        strokeWidth="2.4"
      />
    </svg>
  );
}

export function Brand({
  className,
  tagline = false,
  compact = false,
}: {
  className?: string;
  tagline?: boolean;
  /** Mark only (collapsed sidebar). The name stays available to assistive technology. */
  compact?: boolean;
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark />
      {compact ? (
        <span className="sr-only">CareNexus</span>
      ) : (
        <span className="flex flex-col leading-tight">
          <span className="text-[0.9375rem] font-semibold tracking-tight">CareNexus</span>
          {tagline && <span className="text-xs text-muted-foreground">Connected patients. Coordinated care.</span>}
        </span>
      )}
    </div>
  );
}
