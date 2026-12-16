import { CalendarClock, CheckCircle2, Circle, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/common/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatPlainDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CareTask } from '@/types/care-plans';

const isOverdue = (t: CareTask) =>
  t.dueDate !== null &&
  (t.status === 'REQUESTED' || t.status === 'IN_PROGRESS') &&
  t.dueDate < new Date().toISOString().slice(0, 10);

interface TaskListProps {
  tasks: CareTask[];
  /** Renders the action area for a task (e.g. complete button for patients, status menu for clinicians). */
  action?: (task: CareTask) => React.ReactNode;
  showPlan?: boolean;
}

export function TaskList({ tasks, action, showPlan }: TaskListProps) {
  return (
    <ul className="divide-y rounded-lg border bg-card">
      {tasks.map((t) => (
        <li key={t.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5" aria-hidden>
              {t.status === 'COMPLETED' ? (
                <CheckCircle2 className="size-5 text-success" />
              ) : (
                <Circle className="size-5 text-muted-foreground" />
              )}
            </span>
            <div>
              <p className={cn('font-medium', t.status === 'COMPLETED' && 'text-muted-foreground line-through')}>
                {t.description}
              </p>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {showPlan && t.planTitle && <span>{t.planTitle}</span>}
                {t.dueDate && (
                  <span
                    className={cn('inline-flex items-center gap-1', isOverdue(t) && 'font-medium text-destructive')}
                  >
                    <CalendarClock className="size-3" aria-hidden /> Due {formatPlainDate(t.dueDate)}
                    {isOverdue(t) && ' (overdue)'}
                  </span>
                )}
                <span>{t.owner === 'PATIENT' ? 'Assigned to patient' : 'Care team task'}</span>
                {t.priority === 'urgent' && <Badge variant="destructive">Urgent</Badge>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:justify-end">
            <StatusBadge
              status={
                t.status === 'REQUESTED'
                  ? 'PENDING'
                  : t.status === 'IN_PROGRESS'
                    ? 'ONBOARDING'
                    : t.status === 'COMPLETED'
                      ? 'ACCEPTED'
                      : 'CANCELLED'
              }
            />
            {action?.(t)}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Patient action: complete a task they own. */
export function CompleteTaskButton({
  task,
  onComplete,
}: {
  task: CareTask;
  onComplete: (t: CareTask) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  if (task.owner !== 'PATIENT' || (task.status !== 'REQUESTED' && task.status !== 'IN_PROGRESS')) return null;
  return (
    <Button
      size="sm"
      disabled={busy}
      aria-label={`Mark "${task.description}" as done`}
      onClick={async () => {
        setBusy(true);
        try {
          await onComplete(task);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle2 aria-hidden />} Mark done
    </Button>
  );
}
