import { Progress } from '@/components/ui/progress';

export function PlanProgress({ completed, total }: { completed: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
  return (
    <div className="grid gap-1">
      <Progress value={pct} aria-label={`${completed} of ${total} tasks completed`} />
      <span className="text-xs text-muted-foreground">
        {total === 0 ? 'No tasks yet' : `${completed} of ${total} tasks completed`}
      </span>
    </div>
  );
}
