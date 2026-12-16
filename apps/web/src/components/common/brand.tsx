import { Activity } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Brand({ className, tagline = false }: { className?: string; tagline?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span
        className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"
        aria-hidden
      >
        <Activity className="size-5" />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-lg font-semibold tracking-tight">CareNexus</span>
        {tagline && <span className="text-xs text-muted-foreground">Connected Patients. Coordinated Care.</span>}
      </span>
    </div>
  );
}
