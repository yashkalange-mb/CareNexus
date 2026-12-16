import { MoreHorizontal, Target } from 'lucide-react';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader, type Crumb } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCarePlanDetails } from '@/hooks/use-care-plans';
import { formatPlainDate } from '@/lib/format';
import { errorMessage } from '@/services/api-error';
import { carePlanService, type LifecycleAction } from '@/services/care-plan.service';
import type { CarePlanDetail, CarePlanStatus, CareTask, Goal } from '@/types/care-plans';
import { AddGoalDialog, AddTaskDialog } from './care-plan-forms';
import { PlanProgress } from './progress-bar';
import { CompleteTaskButton, TaskList } from './task-list';

const ACTIONS: Record<CarePlanStatus, Array<[LifecycleAction, string]>> = {
  DRAFT: [
    ['activate', 'Activate plan'],
    ['revoke', 'Discard (revoke)'],
  ],
  ACTIVE: [
    ['hold', 'Put on hold'],
    ['complete', 'Mark complete'],
    ['revoke', 'Revoke'],
  ],
  ON_HOLD: [
    ['resume', 'Resume'],
    ['revoke', 'Revoke'],
  ],
  COMPLETED: [],
  REVOKED: [],
};

/** Shared by clinicians (editable) and patients (read-only, can complete their own tasks). */
export function CarePlanDetailPage({ breadcrumbs }: { breadcrumbs?: Crumb[] }) {
  const { id } = useParams();
  const { activeMembership } = useAuth();
  const plan = useCarePlanDetails(id);
  const isPatient = activeMembership?.role === 'PATIENT';

  if (plan.loading && !plan.data) return <LoadingState rows={5} />;
  if (plan.error) return <ErrorState error={plan.error} onRetry={() => plan.refresh()} />;
  const p = plan.data!;

  const act = async (fn: () => Promise<unknown>, message: string) => {
    try {
      const result = await fn();
      if (result && typeof result === 'object' && 'goals' in result) plan.setData(() => result as CarePlanDetail);
      else plan.refresh(true);
      toast.success(message);
    } catch (e) {
      toast.error(errorMessage(e));
      plan.refresh(true);
    }
  };

  return (
    <>
      <PageHeader
        title={p.title}
        description={isPatient ? undefined : `For ${p.patientName}`}
        breadcrumbs={breadcrumbs ? [...breadcrumbs, { label: p.title }] : undefined}
        actions={
          <div className="flex flex-wrap gap-2">
            <StatusBadge
              status={
                p.status === 'DRAFT'
                  ? 'PENDING'
                  : p.status === 'ON_HOLD'
                    ? 'WITHDRAWN'
                    : p.status === 'COMPLETED'
                      ? 'ACCEPTED'
                      : p.status === 'REVOKED'
                        ? 'CANCELLED'
                        : 'ACTIVE'
              }
            />
            {p.canEdit &&
              ACTIONS[p.status].map(([action, label]) => (
                <Button
                  key={action}
                  size="sm"
                  variant={action === 'activate' || action === 'resume' ? 'default' : 'outline'}
                  onClick={() => act(() => carePlanService.lifecycle(p.id, action), `${label} done`)}
                >
                  {label}
                </Button>
              ))}
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>About this plan</CardTitle>
            <CardDescription>
              {p.periodStart || p.periodEnd
                ? `${formatPlainDate(p.periodStart)} – ${formatPlainDate(p.periodEnd)}`
                : 'No period set'}
              {p.authorName ? ` · by ${p.authorName}` : ''}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <p className="text-sm whitespace-pre-line">{p.description || 'No description.'}</p>
            <PlanProgress completed={p.progress.completed} total={p.progress.total} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>Goals</CardTitle>
            {p.canEdit && <AddGoalDialog planId={p.id} onAdded={() => plan.refresh(true)} />}
          </CardHeader>
          <CardContent>
            {p.goals.length === 0 ? (
              <p className="text-sm text-muted-foreground">No goals yet.</p>
            ) : (
              <ul className="grid gap-3">
                {p.goals.map((g) => (
                  <GoalItem
                    key={g.id}
                    goal={g}
                    canEdit={p.canEdit}
                    onChange={(status) => act(() => carePlanService.updateGoal(g.id, { status }), 'Goal updated')}
                  />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <section className="grid gap-3 lg:col-span-3" aria-labelledby="tasks-heading">
          <div className="flex items-center justify-between">
            <h2 id="tasks-heading" className="text-lg font-semibold">
              Tasks
            </h2>
            {p.canEdit && <AddTaskDialog planId={p.id} onAdded={() => plan.refresh(true)} />}
          </div>
          {p.tasks.length === 0 ? (
            <EmptyState title="No tasks yet" />
          ) : (
            <TaskList
              tasks={p.tasks}
              action={(t) =>
                isPatient ? (
                  p.status === 'ACTIVE' ? (
                    <CompleteTaskButton
                      task={t}
                      onComplete={(task) => act(() => carePlanService.completeTask(task.id), 'Task completed')}
                    />
                  ) : null
                ) : p.canEdit && p.status === 'ACTIVE' ? (
                  <ClinicianTaskMenu
                    task={t}
                    onChange={(status) => act(() => carePlanService.updateTask(t.id, { status }), 'Task updated')}
                  />
                ) : null
              }
            />
          )}
        </section>
      </div>
    </>
  );
}

function GoalItem({
  goal,
  canEdit,
  onChange,
}: {
  goal: Goal;
  canEdit: boolean;
  onChange: (s: Goal['status']) => void;
}) {
  const next: Array<[Goal['status'], string]> =
    goal.status === 'ACTIVE'
      ? [
          ['COMPLETED', 'Mark achieved'],
          ['ON_HOLD', 'Put on hold'],
          ['CANCELLED', 'Cancel'],
        ]
      : goal.status === 'ON_HOLD'
        ? [
            ['ACTIVE', 'Resume'],
            ['CANCELLED', 'Cancel'],
          ]
        : [];
  return (
    <li className="flex items-start justify-between gap-2 text-sm">
      <div className="flex gap-2">
        <Target className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <div>
          <p className="font-medium">{goal.description}</p>
          <p className="text-xs text-muted-foreground">
            {goal.status.toLowerCase().replace('_', ' ')}
            {goal.targetDate ? ` · target ${formatPlainDate(goal.targetDate)}` : ''}
            {goal.priority ? ` · ${goal.priority} priority` : ''}
          </p>
        </div>
      </div>
      {canEdit && next.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" aria-label={`Change status of goal ${goal.description}`}>
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {next.map(([s, label]) => (
              <DropdownMenuItem key={s} onSelect={() => onChange(s)}>
                {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

function ClinicianTaskMenu({
  task,
  onChange,
}: {
  task: CareTask;
  onChange: (s: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED') => void;
}) {
  const next: Array<['IN_PROGRESS' | 'COMPLETED' | 'CANCELLED', string]> =
    task.status === 'REQUESTED'
      ? [
          ['IN_PROGRESS', 'Start'],
          ['COMPLETED', 'Complete'],
          ['CANCELLED', 'Cancel'],
        ]
      : task.status === 'IN_PROGRESS'
        ? [
            ['COMPLETED', 'Complete'],
            ['CANCELLED', 'Cancel'],
          ]
        : [];
  if (!next.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={`Change status of task ${task.description}`}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {next.map(([s, label]) => (
          <DropdownMenuItem key={s} onSelect={() => onChange(s)}>
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
