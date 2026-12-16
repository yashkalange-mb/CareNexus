import { Bell, CalendarClock, HeartPulse, ListChecks } from 'lucide-react';
import { Link } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { ErrorState, FullPageLoader } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CarePlanCards } from '@/features/care-plans/care-plan-list';
import { TaskList } from '@/features/care-plans/task-list';
import { PatientOnboardingPage } from '@/features/onboarding/patient-onboarding-page';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { usePatientCarePlans, usePatientTasks } from '@/hooks/use-care-plans';
import { useMyOnboarding } from '@/hooks/use-onboarding';
import { formatDateTime, formatPlainDate } from '@/lib/format';
import { notificationService } from '@/services/notification.service';

/** Patients who have not finished onboarding see the onboarding steps instead of the dashboard. */
export function PatientHome() {
  const onboarding = useMyOnboarding();
  if (onboarding.loading && !onboarding.data) return <FullPageLoader />;
  if (onboarding.error) return <ErrorState error={onboarding.error} onRetry={() => onboarding.refresh()} />;
  return onboarding.data!.status === 'ACTIVE' ? (
    <PatientDashboard patientId={onboarding.data!.patientProfileId} />
  ) : (
    <PatientOnboardingPage />
  );
}

function PatientDashboard({ patientId }: { patientId: string }) {
  const { user } = useAuth();
  const plans = usePatientCarePlans(patientId);
  const tasks = usePatientTasks();
  const notifications = useAsyncResource('notifications:recent', (s) => notificationService.list(1, 5, undefined, s));
  const open =
    tasks.data?.filter((t) => t.owner === 'PATIENT' && (t.status === 'REQUESTED' || t.status === 'IN_PROGRESS')) ?? [];
  const upcoming = [...open].filter((t) => t.dueDate).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))[0];
  const activePlans = plans.data?.filter((p) => p.status === 'ACTIVE') ?? [];
  const clinicalError = plans.error ?? tasks.error;

  return (
    <>
      <PageHeader title={`Welcome back, ${user?.fullName.split(' ')[0] ?? ''}`} description="Your care at a glance." />
      {clinicalError ? (
        <ErrorState
          error={clinicalError}
          onRetry={() => {
            plans.refresh(true);
            tasks.refresh(true);
          }}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Active care plans"
            value={plans.data ? activePlans.length : '…'}
            icon={HeartPulse}
            to="/patient/care-plans"
          />
          <StatCard
            label="Tasks to do"
            value={tasks.data ? open.length : '…'}
            icon={ListChecks}
            to="/patient/tasks"
            tone="attention"
          />
          <StatCard
            label="Next due date"
            value={upcoming?.dueDate ? formatPlainDate(upcoming.dueDate) : '—'}
            icon={CalendarClock}
            to="/patient/tasks"
            hint={upcoming?.description}
          />
        </div>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="grid content-start gap-3 lg:col-span-2" aria-labelledby="plans-h">
          <h2 id="plans-h" className="font-semibold">
            Current care plans
          </h2>
          {activePlans.length ? (
            <CarePlanCards plans={activePlans} linkBase="/patient/care-plans" />
          ) : (
            <p className="text-sm text-muted-foreground">No active care plans yet.</p>
          )}
          <h2 className="mt-4 font-semibold">Your next tasks</h2>
          {open.length ? (
            <TaskList tasks={open.slice(0, 5)} showPlan />
          ) : (
            <p className="text-sm text-muted-foreground">Nothing to do right now.</p>
          )}
          {open.length > 5 && (
            <Button asChild variant="link" className="justify-self-start px-0">
              <Link to="/patient/tasks">See all tasks</Link>
            </Button>
          )}
        </section>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="size-4" aria-hidden /> Recent updates
            </CardTitle>
          </CardHeader>
          <CardContent>
            {notifications.data?.items.length ? (
              <ul className="grid gap-3 text-sm">
                {notifications.data.items.map((n) => (
                  <li key={n.id}>
                    <p className={n.read ? '' : 'font-medium'}>{n.title}</p>
                    <p className="text-muted-foreground">{n.message}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No updates yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
