import { CalendarClock, Check, CheckCircle2, Circle, CircleDot, CircleSlash, Play } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { StatusBadge, Tag } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { formatPlainDate, localISODate } from '@/lib/format';
import { statusLabel } from '@/lib/status';
import { cn } from '@/lib/utils';
import type { CareTask } from '@/types/care-plans';

export const isOpenTask = (t: CareTask) => t.status === 'REQUESTED' || t.status === 'IN_PROGRESS';

/** Overdue = still open and due before today in the user's local time zone. */
export const isOverdue = (t: CareTask, today = localISODate()) => t.dueDate !== null && isOpenTask(t) && t.dueDate < today;

function addDays(ymd: string, days: number) {
  const d = new Date(`${ymd}T12:00:00`);
  d.setDate(d.getDate() + days);
  return localISODate(d);
}

/** "Due today", "Due tomorrow", "Due Mar 3, 2027", with "(overdue)" when it applies. */
export function dueText(t: CareTask, today = localISODate()): string | null {
  if (!t.dueDate) return null;
  if (isOverdue(t, today)) return `Due ${formatPlainDate(t.dueDate)} (overdue)`;
  if (t.dueDate === today) return 'Due today';
  if (t.dueDate === addDays(today, 1)) return 'Due tomorrow';
  return `Due ${formatPlainDate(t.dueDate)}`;
}

export type TaskGroupKey = 'overdue' | 'today' | 'in-progress' | 'upcoming' | 'anytime' | 'completed' | 'cancelled';
export interface TaskGroup {
  key: TaskGroupKey;
  label: string;
  tasks: CareTask[];
}

const GROUP_LABEL: Record<TaskGroupKey, string> = {
  overdue: 'Overdue',
  today: 'Due today',
  'in-progress': 'In progress',
  upcoming: 'Coming up',
  anytime: 'No due date',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/**
 * Groups tasks into the order a person acts on them. A task belongs to exactly one group: overdue first, then due
 * today, then other in-progress work, then future and undated tasks. Empty groups are omitted.
 */
export function groupTasks(tasks: CareTask[], today = localISODate()): TaskGroup[] {
  const buckets: Record<TaskGroupKey, CareTask[]> = {
    overdue: [],
    today: [],
    'in-progress': [],
    upcoming: [],
    anytime: [],
    completed: [],
    cancelled: [],
  };
  for (const t of tasks) {
    if (t.status === 'COMPLETED') buckets.completed.push(t);
    else if (t.status === 'CANCELLED') buckets.cancelled.push(t);
    else if (isOverdue(t, today)) buckets.overdue.push(t);
    else if (t.dueDate === today) buckets.today.push(t);
    else if (t.status === 'IN_PROGRESS') buckets['in-progress'].push(t);
    else if (t.dueDate) buckets.upcoming.push(t);
    else buckets.anytime.push(t);
  }
  const byDue = (a: CareTask, b: CareTask) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
  buckets.overdue.sort(byDue);
  buckets.upcoming.sort(byDue);
  buckets['in-progress'].sort(byDue);
  buckets.completed.sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
  return (Object.keys(buckets) as TaskGroupKey[])
    .filter((k) => buckets[k].length > 0)
    .map((k) => ({ key: k, label: GROUP_LABEL[k], tasks: buckets[k] }));
}

function StatusIcon({ status }: { status: CareTask['status'] }) {
  const cls = 'size-5 shrink-0';
  switch (status) {
    case 'COMPLETED':
      return <CheckCircle2 className={cn(cls, 'text-success')} aria-hidden />;
    case 'IN_PROGRESS':
      return <CircleDot className={cn(cls, 'text-info')} aria-hidden />;
    case 'CANCELLED':
      return <CircleSlash className={cn(cls, 'text-subtle-foreground')} aria-hidden />;
    default:
      return <Circle className={cn(cls, 'text-border-strong')} aria-hidden />;
  }
}

interface TaskListProps {
  tasks: CareTask[];
  /** Renders the action area for a task (e.g. start/complete for patients, status menu for clinicians). */
  action?: (task: CareTask) => ReactNode;
  showPlan?: boolean;
  /** Hide the "who does this" metadata (e.g. in the patient's own list where every task is theirs). */
  hideOwner?: boolean;
  className?: string;
}

export function TaskList({ tasks, action, showPlan, hideOwner, className }: TaskListProps) {
  const today = localISODate();
  return (
    <ul className={cn('divide-y overflow-hidden rounded-xl border bg-card shadow-xs', className)}>
      {tasks.map((t) => {
        const due = dueText(t, today);
        const overdue = isOverdue(t, today);
        const closed = t.status === 'COMPLETED' || t.status === 'CANCELLED';
        const actions = action?.(t);
        return (
          <li key={t.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5">
                <StatusIcon status={t.status} />
              </span>
              <div className="min-w-0">
                <p className={cn('font-medium text-pretty', closed && 'text-muted-foreground')}>
                  {t.description}
                  {t.status === 'REQUESTED' && <span className="sr-only"> ({statusLabel('task', t.status)})</span>}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {showPlan && t.planTitle && <span className="truncate">{t.planTitle}</span>}
                  {due && !closed && (
                    <span className={cn('inline-flex items-center gap-1 tabular', overdue && 'font-medium text-destructive')}>
                      <CalendarClock className="size-3.5" aria-hidden /> {due}
                    </span>
                  )}
                  {t.status === 'COMPLETED' && t.completedAt && (
                    <span className="inline-flex items-center gap-1">
                      <Check className="size-3.5" aria-hidden /> Done {formatPlainDate(t.completedAt.slice(0, 10))}
                    </span>
                  )}
                  {!hideOwner && <span>{t.owner === 'PATIENT' ? 'Patient task' : 'Care team task'}</span>}
                  {t.priority === 'urgent' && <Tag tone="danger">Urgent</Tag>}
                </p>
              </div>
            </div>
            {(t.status !== 'REQUESTED' || actions) && (
              <div className="flex shrink-0 items-center gap-2 pl-8 sm:pl-0">
                {t.status !== 'REQUESTED' && <StatusBadge domain="task" status={t.status} />}
                {actions}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Patient actions on a task they own: start it, then mark it done. Patients cannot cancel tasks, and tasks owned by
 * the care team show no actions. The API enforces the same rules.
 */
export function PatientTaskActions({
  task,
  onStart,
  onComplete,
}: {
  task: CareTask;
  onStart?: (t: CareTask) => Promise<void>;
  onComplete: (t: CareTask) => Promise<void>;
}) {
  const [busy, setBusy] = useState<'start' | 'complete' | null>(null);
  if (task.owner !== 'PATIENT' || !isOpenTask(task)) return null;
  const run = async (kind: 'start' | 'complete', fn: (t: CareTask) => Promise<void>) => {
    setBusy(kind);
    try {
      await fn(task);
    } finally {
      setBusy(null);
    }
  };
  // 44 px tall on phones (touch target), compact from `sm` up where a pointer is likely.
  const touch = 'h-11 px-4 sm:h-8 sm:px-3';
  return (
    <div className="flex gap-2">
      {onStart && task.status === 'REQUESTED' && (
        <Button
          size="sm"
          className={touch}
          variant="outline"
          loading={busy === 'start'}
          disabled={busy !== null}
          aria-label={`Start "${task.description}"`}
          onClick={() => run('start', onStart)}
        >
          <Play aria-hidden /> Start
        </Button>
      )}
      <Button
        size="sm"
        className={touch}
        loading={busy === 'complete'}
        disabled={busy !== null}
        aria-label={`Mark "${task.description}" as done`}
        onClick={() => run('complete', onComplete)}
      >
        <Check aria-hidden /> Mark done
      </Button>
    </div>
  );
}
