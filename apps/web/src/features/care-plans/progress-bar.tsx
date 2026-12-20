import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

/**
 * Task completion for a plan, computed from real task counts. It describes tasks done, not clinical progress, and says
 * so in its label.
 */
export function PlanProgress({
  completed,
  total,
  className,
}: {
  completed: number;
  total: number;
  className?: string;
}) {
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
  return (
    <div className={cn('grid gap-1.5', className)}>
      {total > 0 && (
        <Progress
          value={pct}
          aria-label={`${completed} of ${total} tasks completed`}
          indicatorClassName={completed === total ? 'bg-success' : undefined}
        />
      )}
      <span className="text-xs text-muted-foreground tabular">
        {total === 0 ? 'No tasks yet' : `${completed} of ${total} tasks completed`}
      </span>
    </div>
  );
}
