import { ArrowRight, Bell, CalendarCheck2, CheckCircle2, ClipboardList, ShieldAlert, ShieldCheck, Sparkles, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { Section } from '@/components/common/section';
import { StatusBadge } from '@/components/common/status-badge';
import { UserAvatar } from '@/components/common/user-avatar';
import { DashboardSkeleton, ErrorState } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CarePlanCards } from '@/features/care-plans/care-plan-list';
import { groupTasks, isOpenTask, PatientTaskActions, TaskList } from '@/features/care-plans/task-list';
import { usePatientTaskActions } from '@/features/care-plans/use-task-actions';
import { PatientOnboardingPage } from '@/features/onboarding/patient-onboarding-page';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { usePatientCarePlans, usePatientTasks } from '@/hooks/use-care-plans';
import { useConsentHistory, useMyOnboarding } from '@/hooks/use-onboarding';
import { useCareTeam } from '@/hooks/use-patients';
import { firstName, formatRelative, formatToday, greeting, localISODate, pluralize } from '@/lib/format';
import { RESPONSIBILITY_LABEL } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { notificationService } from '@/services/notification.service';
import type { CareTask } from '@/types/care-plans';
import type { ConsentStatus } from '@/types/onboarding';

/** Patients who have not finished onboarding see the onboarding journey instead of the dashboard. */
export function PatientHome() {
  const onboarding = useMyOnboarding();
  if (onboarding.loading && !onboarding.data) return <DashboardSkeleton metrics={0} label="Loading your home page" />;
  if (onboarding.error) return <ErrorState error={onboarding.error} onRetry={() => onboarding.refresh()} />;
  return onboarding.data!.status === 'ACTIVE' ? (
    <PatientDashboard patientId={onboarding.data!.patientProfileId} />
  ) : (
    <PatientOnboardingPage />
  );
}

type NextStep = {
  tone: 'attention' | 'calm' | 'done';
  icon: ReactNode;
  title: string;
  body: ReactNode;
  action?: ReactNode;
};

/** The single most useful thing to do now, from explicit data only (consent reviews, overdue and due tasks). */
function nextStep(open: CareTask[], consentsNeedingReview: ConsentStatus[], today: string): NextStep | null {
  if (consentsNeedingReview.length > 0) {
    return {
      tone: 'attention',
      icon: <ShieldAlert />,
      title: 'Please review an updated document',
      body: `${consentsNeedingReview.map((c) => c.title).join(', ')} changed since you last agreed.`,
      action: (
        <Button asChild>
          <Link to="/patient/consent">
            Review now <ArrowRight aria-hidden />
          </Link>
        </Button>
      ),
    };
  }
  const groups = groupTasks(open, today);
  const overdue = groups.find((g) => g.key === 'overdue')?.tasks ?? [];
  if (overdue.length > 0) {
    return {
      tone: 'attention',
      icon: <TriangleAlert />,
      title: overdue.length === 1 ? 'One task is past its due date' : `${overdue.length} tasks are past their due date`,
      body: overdue.length === 1 ? overdue[0].description : 'Catch up when you can, or let your care team know if something is in the way.',
      action: (
        <Button asChild>
          <Link to="/patient/tasks">
            Go to my tasks <ArrowRight aria-hidden />
          </Link>
        </Button>
      ),
    };
  }
  const dueToday = groups.find((g) => g.key === 'today')?.tasks ?? [];
  if (dueToday.length > 0) {
    return {
      tone: 'calm',
      icon: <CalendarCheck2 />,
      title: dueToday.length === 1 ? 'You have one task due today' : `You have ${dueToday.length} tasks due today`,
      body: dueToday.length === 1 ? dueToday[0].description : 'Mark each one done as you finish it.',
    };
  }
  const mine = open.filter((t) => t.owner === 'PATIENT');
  if (mine.length > 0) {
    return {
      tone: 'calm',
      icon: <Sparkles />,
      title: 'Nothing due today',
      body: `You have ${pluralize(mine.length, 'task')} coming up. You can get ahead whenever you like.`,
    };
  }
  return {
    tone: 'done',
    icon: <CheckCircle2 />,
    title: "You're all caught up",
    body: 'There is nothing for you to do right now. Your care team will add tasks to your plan when needed.',
  };
}

const STEP_TONE = {
  attention: 'border-warning-border bg-warning-soft/50 [&_.step-icon]:bg-warning-soft [&_.step-icon]:text-warning',
  calm: 'border-primary/25 bg-primary-soft/40 [&_.step-icon]:bg-primary-soft [&_.step-icon]:text-primary-soft-foreground',
  done: 'bg-card [&_.step-icon]:bg-success-soft [&_.step-icon]:text-success',
} as const;

function PatientDashboard({ patientId }: { patientId: string }) {
  const { user } = useAuth();
  const plans = usePatientCarePlans(patientId);
  const tasks = usePatientTasks();
  const team = useCareTeam(patientId);
  const consent = useConsentHistory();
  const notifications = useAsyncResource('notifications:recent', (s) => notificationService.list(1, 4, undefined, s));
  const { start, complete } = usePatientTaskActions(tasks.setData, () => tasks.refresh(true));

  const today = localISODate();
  const open = tasks.data?.filter(isOpenTask) ?? [];
  const groups = groupTasks(open, today);
  const focus = groups
    .filter((g) => g.key === 'overdue' || g.key === 'today' || g.key === 'in-progress')
    .flatMap((g) => g.tasks)
    .slice(0, 5);
  const upcoming = groups
    .filter((g) => g.key === 'upcoming' || g.key === 'anytime')
    .flatMap((g) => g.tasks)
    .slice(0, focus.length ? 3 : 5);
  const activePlans = plans.data?.filter((p) => p.status === 'ACTIVE' || p.status === 'ON_HOLD') ?? [];
  const reviewNeeded = consent.data?.documents.filter((d) => d.status === 'RECONSENT_REQUIRED') ?? [];
  // Consent only refines the suggestion; if it fails to load, tasks still drive the next step.
  const step = tasks.data && (consent.data || consent.error) ? nextStep(open, reviewNeeded, today) : null;
  const name = firstName(user?.fullName);

  return (
    <>
      <PageHeader eyebrow={formatToday()} title={`${greeting()}${name ? `, ${name}` : ''}`} description="Here's what's happening with your care." />

      {/* Most important next action */}
      {tasks.error ? (
        <ErrorState error={tasks.error} onRetry={() => tasks.refresh(true)} compact />
      ) : !step ? (
        <Skeleton className="h-28 rounded-xl" />
      ) : (
        <section
          aria-labelledby="next-step-title"
          className={cn('flex flex-col gap-4 rounded-xl border p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6', STEP_TONE[step.tone])}
        >
          <div className="flex gap-4">
            <span className="step-icon flex size-11 shrink-0 items-center justify-center rounded-full [&_svg]:size-5" aria-hidden>
              {step.icon}
            </span>
            <div className="min-w-0">
              <p className="type-overline text-muted-foreground">Next step</p>
              <h2 id="next-step-title" className="type-section mt-0.5">
                {step.title}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
            </div>
          </div>
          {step.action && <div className="shrink-0">{step.action}</div>}
        </section>
      )}

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 gap-8">
          {tasks.data && open.length > 0 && (
            <Section
              title={focus.length ? 'Today' : 'Coming up'}
              description={focus.length ? 'Due today, overdue, or already started.' : undefined}
              actions={
                <Button asChild variant="ghost" size="sm">
                  <Link to="/patient/tasks">
                    All tasks <ArrowRight aria-hidden />
                  </Link>
                </Button>
              }
            >
              <TaskList
                tasks={focus.length ? focus : upcoming}
                showPlan
                action={(t) => <PatientTaskActions task={t} onStart={start} onComplete={complete} />}
              />
              {focus.length > 0 && upcoming.length > 0 && (
                <>
                  <h3 className="type-overline mt-6 mb-2 text-muted-foreground">Coming up</h3>
                  <TaskList
                    tasks={upcoming}
                    showPlan
                    action={(t) => <PatientTaskActions task={t} onStart={start} onComplete={complete} />}
                  />
                </>
              )}
            </Section>
          )}

          <Section
            title="Your care plans"
            actions={
              activePlans.length > 0 ? (
                <Button asChild variant="ghost" size="sm">
                  <Link to="/patient/care-plans">
                    All plans <ArrowRight aria-hidden />
                  </Link>
                </Button>
              ) : undefined
            }
          >
            {plans.error ? (
              <ErrorState error={plans.error} onRetry={() => plans.refresh(true)} compact />
            ) : !plans.data ? (
              <Skeleton className="h-24 rounded-xl" />
            ) : activePlans.length ? (
              <CarePlanCards plans={activePlans} linkBase="/patient/care-plans" />
            ) : (
              <div className="flex items-center gap-3 rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
                <ClipboardList className="size-5 shrink-0" aria-hidden />
                Your clinician hasn't shared a care plan yet. You'll get a notification when they do.
              </div>
            )}
          </Section>
        </div>

        <aside className="grid gap-6">
          <SideCard title="Your care team" to="/patient/care-team" linkLabel="View care team">
            {team.error ? (
              <p className="text-sm text-muted-foreground">Your care team couldn't be loaded right now.</p>
            ) : !team.data ? (
              <Skeleton className="h-12" />
            ) : team.data.active.length === 0 ? (
              <p className="text-sm text-muted-foreground">Your coordinator will assign your care team soon.</p>
            ) : (
              <ul className="grid gap-3">
                {team.data.active.slice(0, 3).map((m) => (
                  <li key={m.assignmentId} className="flex items-center gap-3">
                    <UserAvatar name={m.fullName} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{m.fullName}</p>
                      <p className="text-xs text-muted-foreground">{RESPONSIBILITY_LABEL[m.responsibility]}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SideCard>

          <SideCard title="Consent & privacy" to="/patient/consent" linkLabel="Manage consent">
            {consent.error ? (
              <p className="text-sm text-muted-foreground">Consent status couldn't be loaded right now.</p>
            ) : !consent.data ? (
              <Skeleton className="h-12" />
            ) : consent.data.documents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No consent documents to review.</p>
            ) : (
              <ul className="grid gap-2">
                {consent.data.documents.map((d) => (
                  <li key={d.documentId} className="flex min-w-0 items-center justify-between gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <ShieldCheck className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="truncate">{d.title}</span>
                    </span>
                    <StatusBadge domain="consent" status={d.status} size="sm" />
                  </li>
                ))}
              </ul>
            )}
          </SideCard>

          <SideCard title="Recent updates" to="/patient/notifications" linkLabel="All notifications">
            {notifications.error ? (
              <p className="text-sm text-muted-foreground">Updates couldn't be loaded right now.</p>
            ) : !notifications.data ? (
              <Skeleton className="h-16" />
            ) : notifications.data.items.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Bell className="size-4" aria-hidden /> No updates yet.
              </p>
            ) : (
              <ul className="grid gap-3">
                {notifications.data.items.map((n) => (
                  <li key={n.id} className="text-sm">
                    <p className={cn('flex items-center gap-1.5', n.read ? 'font-medium' : 'font-semibold')}>
                      {!n.read && (
                        <>
                          <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                          <span className="sr-only">Unread: </span>
                        </>
                      )}
                      <span className="truncate">{n.title}</span>
                    </p>
                    <p className="line-clamp-2 text-muted-foreground">{n.message}</p>
                    <p className="text-xs text-subtle-foreground">{formatRelative(n.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </SideCard>
        </aside>
      </div>
    </>
  );
}

function SideCard({ title, to, linkLabel, children }: { title: string; to: string; linkLabel: string; children: ReactNode }) {
  return (
    <Section
      title={title}
      headingLevel={2}
      card
      actions={
        <Link to={to} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          {linkLabel}
        </Link>
      }
    >
      {children}
    </Section>
  );
}
