import { Target } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Card, CardContent } from '@/components/ui/card';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { usePatientCarePlans, usePatientTasks } from '@/hooks/use-care-plans';
import { useMyPatientProfile } from '@/hooks/use-patients';
import { formatPlainDate } from '@/lib/format';
import { errorMessage } from '@/services/api-error';
import { carePlanService } from '@/services/care-plan.service';
import { CarePlanCards } from './care-plan-list';
import { CompleteTaskButton, TaskList } from './task-list';

export function MyCarePlansPage() {
  const profile = useMyPatientProfile();
  const plans = usePatientCarePlans(profile.data?.id);
  const error = profile.error ?? plans.error;
  return (
    <>
      <PageHeader title="My care plans" description="Plans your care team has shared with you." />
      {error ? (
        <ErrorState error={error} onRetry={() => (profile.error ? profile.refresh() : plans.refresh())} />
      ) : !plans.data ? (
        <LoadingState rows={2} />
      ) : plans.data.length === 0 ? (
        <EmptyState
          title="No care plans yet"
          description="Your clinician will share a plan with you when it's ready."
        />
      ) : (
        <CarePlanCards plans={plans.data} linkBase="/patient/care-plans" />
      )}
    </>
  );
}

export function MyTasksPage() {
  const tasks = usePatientTasks();
  const open = tasks.data?.filter((t) => t.status === 'REQUESTED' || t.status === 'IN_PROGRESS') ?? [];
  const done = tasks.data?.filter((t) => t.status === 'COMPLETED') ?? [];
  return (
    <>
      <PageHeader title="My tasks" description="Things your care team has asked you to do." />
      {tasks.loading && !tasks.data ? (
        <LoadingState rows={3} />
      ) : tasks.error ? (
        <ErrorState error={tasks.error} onRetry={() => tasks.refresh()} />
      ) : tasks.data!.length === 0 ? (
        <EmptyState title="No tasks" description="Tasks appear here when your care plan is active." />
      ) : (
        <div className="grid gap-6">
          <section aria-labelledby="open-tasks" className="grid gap-2">
            <h2 id="open-tasks" className="font-semibold">
              To do ({open.length})
            </h2>
            {open.length ? (
              <TaskList
                tasks={open}
                showPlan
                action={(t) => (
                  <CompleteTaskButton
                    task={t}
                    onComplete={async (task) => {
                      try {
                        const updated = await carePlanService.completeTask(task.id);
                        tasks.setData((prev) => prev?.map((x) => (x.id === updated.id ? { ...x, ...updated } : x)));
                        toast.success('Nice work — task completed');
                      } catch (e) {
                        toast.error(errorMessage(e));
                        tasks.refresh(true);
                      }
                    }}
                  />
                )}
              />
            ) : (
              <p className="text-sm text-muted-foreground">You're all caught up.</p>
            )}
          </section>
          {done.length > 0 && (
            <section aria-labelledby="done-tasks" className="grid gap-2">
              <h2 id="done-tasks" className="font-semibold">
                Completed
              </h2>
              <TaskList tasks={done} showPlan />
            </section>
          )}
        </div>
      )}
    </>
  );
}

/** Goals across the patient's active plans. */
export function MyGoalsPage() {
  const profile = useMyPatientProfile();
  const plans = usePatientCarePlans(profile.data?.id);
  const active = plans.data?.filter((p) => p.status === 'ACTIVE' || p.status === 'ON_HOLD') ?? [];
  const details = useAsyncResource(
    `goals:${active.map((p) => p.id).join(',')}`,
    () => Promise.all(active.map((p) => carePlanService.get(p.id))),
    { enabled: Boolean(plans.data) },
  );
  const error = profile.error ?? plans.error ?? details.error;
  const goals = details.data?.flatMap((p) => p.goals.map((g) => ({ ...g, planTitle: p.title }))) ?? [];
  return (
    <>
      <PageHeader title="My goals" description="What you and your care team are working towards." />
      {error ? (
        <ErrorState error={error} onRetry={() => details.refresh(true)} />
      ) : !details.data ? (
        <LoadingState rows={2} />
      ) : goals.length === 0 ? (
        <EmptyState title="No goals yet" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {goals.map((g) => (
            <Card key={g.id}>
              <CardContent className="flex gap-3 pt-6">
                <Target className="mt-0.5 size-5 text-primary" aria-hidden />
                <div>
                  <p className="font-medium">{g.description}</p>
                  <p className="text-sm text-muted-foreground">
                    {g.planTitle} · {g.status.toLowerCase().replace('_', ' ')}
                    {g.targetDate ? ` · target ${formatPlainDate(g.targetDate)}` : ''}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
