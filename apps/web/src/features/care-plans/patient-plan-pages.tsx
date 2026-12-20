import { CalendarDays, ClipboardList, ListChecks, Target } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/common/page-header';
import { Section } from '@/components/common/section';
import { StatusBadge } from '@/components/common/status-badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { usePatientCarePlans, usePatientTasks } from '@/hooks/use-care-plans';
import { useMyPatientProfile } from '@/hooks/use-patients';
import { formatPlainDate, pluralize } from '@/lib/format';
import { PRIORITY_LABEL } from '@/lib/labels';
import { carePlanService } from '@/services/care-plan.service';
import type { Goal } from '@/types/care-plans';
import { CarePlanCards } from './care-plan-list';
import { groupTasks, isOpenTask, isOverdue, PatientTaskActions, TaskList } from './task-list';
import { usePatientTaskActions } from './use-task-actions';

export function MyCarePlansPage() {
  const profile = useMyPatientProfile();
  const plans = usePatientCarePlans(profile.data?.id);
  const error = profile.error ?? plans.error;
  const current = plans.data?.filter((p) => p.status === 'ACTIVE' || p.status === 'ON_HOLD') ?? [];
  const past = plans.data?.filter((p) => p.status === 'COMPLETED' || p.status === 'REVOKED') ?? [];
  return (
    <>
      <PageHeader
        title="My care plans"
        description="Plans your care team has shared with you, with the goals and tasks that belong to each."
      />
      {error ? (
        <ErrorState error={error} onRetry={() => (profile.error ? profile.refresh() : plans.refresh())} />
      ) : !plans.data ? (
        <LoadingState rows={2} />
      ) : plans.data.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No care plans yet"
          description="Your clinician will share a plan with you when it's ready. You'll get a notification when it is."
        />
      ) : (
        <div className="grid gap-8">
          {current.length > 0 && (
            <Section title="Current plans">
              <CarePlanCards plans={current} linkBase="/patient/care-plans" />
            </Section>
          )}
          {past.length > 0 && (
            <Section title="Past plans" description="Completed or withdrawn plans stay here for your reference.">
              <CarePlanCards plans={past} linkBase="/patient/care-plans" />
            </Section>
          )}
        </div>
      )}
    </>
  );
}

const COMPLETED_PREVIEW = 5;

export function MyTasksPage() {
  const tasks = usePatientTasks();
  const { start, complete } = usePatientTaskActions(tasks.setData, () => tasks.refresh(true));
  const [showAllDone, setShowAllDone] = useState(false);
  const all = tasks.data ?? [];
  const open = all.filter(isOpenTask);
  const overdue = open.filter((t) => isOverdue(t));
  const groups = groupTasks(all);

  return (
    <>
      <PageHeader
        title="My tasks"
        description="Things your care team has asked you to do. Start a task when you begin it, and mark it done when you finish."
        meta={
          tasks.data && all.length > 0 ? (
            <span className="text-sm text-muted-foreground tabular">
              {pluralize(open.length, 'task')} to do
              {overdue.length > 0 && <span className="text-destructive"> · {overdue.length} overdue</span>}
            </span>
          ) : undefined
        }
      />
      {tasks.loading && !tasks.data ? (
        <LoadingState rows={3} />
      ) : tasks.error ? (
        <ErrorState error={tasks.error} onRetry={() => tasks.refresh()} />
      ) : all.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No tasks"
          description="Tasks appear here once your care team activates a care plan with tasks for you."
        />
      ) : (
        <div className="grid gap-8">
          {open.length === 0 && (
            <p className="rounded-xl border border-success-border bg-success-soft px-4 py-3 text-sm text-success" role="status">
              You're all caught up. There's nothing left to do right now.
            </p>
          )}
          {groups
            .filter((g) => g.key !== 'cancelled')
            .map((g) => {
              const isDone = g.key === 'completed';
              const visible = isDone && !showAllDone ? g.tasks.slice(0, COMPLETED_PREVIEW) : g.tasks;
              return (
                <Section
                  key={g.key}
                  title={g.label}
                  actions={<span className="text-sm text-muted-foreground tabular">{g.tasks.length}</span>}
                >
                  <TaskList
                    tasks={visible}
                    showPlan
                    hideOwner
                    action={(t) => <PatientTaskActions task={t} onStart={start} onComplete={complete} />}
                  />
                  {isDone && g.tasks.length > COMPLETED_PREVIEW && (
                    <Button variant="ghost" size="sm" className="mt-2 justify-self-start" onClick={() => setShowAllDone((v) => !v)}>
                      {showAllDone ? 'Show fewer' : `Show all ${g.tasks.length} completed tasks`}
                    </Button>
                  )}
                </Section>
              );
            })}
        </div>
      )}
    </>
  );
}

function GoalCard({ goal }: { goal: Goal }) {
  return (
    <li className="flex gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground" aria-hidden>
        <Target className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="font-medium text-pretty">{goal.description}</p>
          <StatusBadge domain="goal" status={goal.status} size="sm" />
        </div>
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {goal.targetDate && (
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3.5" aria-hidden /> Target {formatPlainDate(goal.targetDate)}
            </span>
          )}
          {goal.priority && <span>{PRIORITY_LABEL[goal.priority] ?? goal.priority}</span>}
        </p>
      </div>
    </li>
  );
}

/** Goals across the patient's current plans, grouped by plan so it's clear where each goal comes from. */
export function MyGoalsPage() {
  const profile = useMyPatientProfile();
  const plans = usePatientCarePlans(profile.data?.id);
  const active = plans.data?.filter((p) => p.status === 'ACTIVE' || p.status === 'ON_HOLD') ?? [];
  const details = useAsyncResource(
    `goals:${active.map((p) => p.id).join(',')}`,
    (signal) => Promise.all(active.map((p) => carePlanService.get(p.id, signal))),
    { enabled: Boolean(plans.data) },
  );
  const error = profile.error ?? plans.error ?? details.error;
  const withGoals = details.data?.filter((p) => p.goals.length > 0) ?? [];
  return (
    <>
      <PageHeader title="My goals" description="What you and your care team are working towards together." />
      {error ? (
        <ErrorState
          error={error}
          onRetry={() => (profile.error ? profile.refresh() : plans.error ? plans.refresh() : details.refresh(true))}
        />
      ) : !details.data ? (
        <LoadingState rows={2} />
      ) : withGoals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals yet"
          description="Your clinician adds goals to your care plan. They'll appear here when there are some."
        />
      ) : (
        <div className="grid gap-8">
          {withGoals.map((p) => (
            <Section
              key={p.id}
              title={p.title}
              description={
                <>
                  {pluralize(p.goals.length, 'goal')} ·{' '}
                  <Link to={`/patient/care-plans/${p.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
                    View plan
                  </Link>
                </>
              }
            >
              <ul className="grid gap-3 md:grid-cols-2">
                {p.goals.map((g) => (
                  <GoalCard key={g.id} goal={g} />
                ))}
              </ul>
            </Section>
          ))}
        </div>
      )}
    </>
  );
}
