import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** A single real count with an optional link to the list it summarises. */
export function StatCard({
  label,
  value,
  icon: Icon,
  to,
  tone = 'default',
  hint,
}: {
  label: string;
  value: number | string;
  icon: LucideIcon;
  to?: string;
  tone?: 'default' | 'attention';
  hint?: string;
}) {
  const body = (
    <CardContent className="flex items-center gap-4 pt-6">
      <span
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-lg',
          tone === 'attention' && Number(value) > 0
            ? 'bg-warning/15 text-foreground'
            : 'bg-accent text-accent-foreground',
        )}
        aria-hidden
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        <p className="text-sm text-muted-foreground">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </CardContent>
  );
  return (
    <Card className={cn(to && 'transition-colors hover:border-primary/40')}>
      {to ? (
        <Link to={to} className="block rounded-xl focus-visible:outline-2">
          {body}
        </Link>
      ) : (
        body
      )}
    </Card>
  );
}
