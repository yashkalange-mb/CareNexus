import { CalendarRange, CircleCheck, MoreHorizontal, Pause, Play, RefreshCw, Target, Undo2, UserRound, XCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader, type Crumb } from '@/components/common/page-header';
import { Section } from '@/components/common/section';
import { StatusBadge } from '@/components/common/status-badge';
import { DetailSkeleton, EmptyState, ErrorState } from '@/components/feedback/page-states';
import { ConfirmDialog } from '@/components/forms/confirm-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TreatmentConsentBanner, useTreatmentConsent } from '@/features/consent/treatment-consent';
import { useCarePlanDetails } from '@/hooks/use-care-plans';
import { notifyError } from '@/lib/errors';
import { formatPeriod, formatPlainDate, formatRelative } from '@/lib/format';
import { PRIORITY_LABEL } from '@/lib/labels';
import { isApiError } from '@/services/api-error';
import { carePlanService, type LifecycleAction } from '@/services/care-plan.service';
import type { CarePlanDetail, CarePlanStatus, CareTask, Goal } from '@/types/care-plans';
import { AddGoalDialog, AddTaskDialog } from './care-plan-forms';
import { PlanProgress } from './progress-bar';
import { groupTasks, PatientTaskActions, TaskList } from './task-list';

interface LifecycleDef {
  action: LifecycleAction;
  label: string;
  icon: ReactNode;
  variant: 'default' | 'outline' | 'ghost-danger';
  /** Consequential transitions ask for confirmation with an explanation. */
  confirm?: { title: string; description: string; confirmLabel: string; destructive?: boolean };
}

const ACTIONS: Record<CarePlanStatus, LifecycleDef[]> = {
  DRAFT: [
    {
      action: 'activate',
      label: 'Activate plan',
      icon: <Play aria-hidden />,
      variant: 'default',
      confirm: {
        title: 'Activate this care plan?',
        description:
          'The patient will be able to see the plan, its goals and tasks, and start working on their tasks.',
        confirmLabel: 'Activate plan',
      },
    },
    {
      action: 'revoke',
      label: 'Discard draft',
      icon: <XCircle aria-hidden />,
      variant: 'ghost-danger',
      confirm: {
        title: 'Discard this draft?',
        description: 'The draft is revoked and can no longer be edited or activated. This cannot be undone.',
        confirmLabel: 'Discard draft',
        destructive: true,
      },
    },
  ],
  ACTIVE: [
    { action: 'hold', label: 'Put on hold', icon: <Pause aria-hidden />, variant: 'outline' },
    {
      action: 'complete',
      label: 'Mark complete',
      icon: <CircleCheck aria-hidden />,
      variant: 'outline',
      confirm: {
        title: 'Mark this care plan complete?',
        description:
          'A completed plan is closed: goals and tasks can no longer be changed and the patient sees it under past plans.',
        confirmLabel: 'Mark complete',
      },
    },
    {
      action: 'revoke',
      label: 'Revoke',
      icon: <XCircle aria-hidden />,
      variant: 'ghost-danger',
      confirm: {
        title: 'Revoke this care plan?',
        description:
          'Revoking withdraws the plan. It stays in the record but can no longer be changed or resumed. This cannot be undone.',
        confirmLabel: 'Revoke plan',
        destructive: true,
      },
    },
  ],
  ON_HOLD: [
    { action: 'resume', label: 'Resume', icon: <Undo2 aria-hidden />, variant: 'default' },
    {
      action: 'revoke',
      label: 'Revoke',
      icon: <XCircle aria-hidden />,
      variant: 'ghost-danger',
      confirm: {
        title: 'Revoke this care plan?',
        description:
          'Revoking withdraws the plan. It stays in the record but can no longer be changed or resumed. This cannot be undone.',
        confirmLabel: 'Revoke plan',
        destructive: true,
      },
    },
  ],
  COMPLETED: [],
  REVOKED: [],
};

/** Shared by clinicians (editable, consent-aware) and patients (read-only; they can start and complete their own tasks). */
export function CarePlanDetailPage({ breadcrumbs }: { breadcrumbs?: Crumb[] }) {
  const { id } = useParams();
  const { activeMembership } = useAuth();
  const plan = useCarePlanDetails(id);
  const isPatient = activeMembership?.role === 'PATIENT';
  const consent = useTreatmentConsent(plan.data?.patientProfileId, !isPatient && Boolean(plan.data?.canEdit));
  const [conflict, setConflict] = useState(false);

  if (plan.loading && !plan.data) return <DetailSkeleton label="Loading care plan" />;
  if (plan.error && !plan.data) {
    const list = breadcrumbs?.find((c) => c.to);
    return (
      <ErrorState
        error={plan.error}
        onRetry={() => plan.refresh()}
        back={list?.to ? { to: list.to, label: `Back to ${list.label.toLowerCase()}` } : undefined}
      />
    );
  }
  const p = plan.data!;
  const blocked = consent.blocked;
  const writable = p.canEdit && !blocked && !conflict;
  const isActive = p.status === 'ACTIVE';

  /** Runs a clinician/patient mutation; a stale-version conflict keeps the page as-is and offers a safe reload. */
  const act = async (fn: () => Promise<unknown>, message: string) => {
    try {
      const result = await fn();
      if (result && typeof result === 'object' && 'goals' in result) plan.setData(() => result as CarePlanDetail);
      else plan.refresh(true);
      toast.success(message);
    } catch (e) {
      if (isApiError(e) && e.code === 'CONFLICT') {
        setConflict(true);
        return;
      }
      notifyError(e);
      if (isApiError(e) && e.code === 'CONSENT_REQUIRED') consent.refresh(true);
      plan.refresh(true);
    }
  };

  const reload = () => {
    setConflict(false);
    plan.refresh(true);
  };

  const patientStart = (t: CareTask) =>
    act(() => carePlanService.updateTask(t.id, { status: 'IN_PROGRESS' }), 'Task started');
  const patientComplete = (t: CareTask) =>
    act(() => carePlanService.completeTask(t.id), 'Nice work — task completed');

  const groups = groupTasks(p.tasks);
  const patientLink =
    activeMembership?.role === 'CLINICIAN' ? `/clinician/patients/${p.patientProfileId}` : undefined;

  return (
    <>
      <PageHeader
        title={p.title}
        breadcrumbs={breadcrumbs ? [...breadcrumbs, { label: p.title }] : undefined}
        meta={
          <>
            <StatusBadge domain="carePlan" status={p.status} />
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <CalendarRange className="size-3.5" aria-hidden /> {formatPeriod(p.periodStart, p.periodEnd)}
            </span>
            {!isPatient && (
              <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <UserRound className="size-3.5" aria-hidden />
                {patientLink ? (
                  <Link to={patientLink} className="font-medium text-foreground underline-offset-4 hover:underline">
                    {p.patientName}
                  </Link>
                ) : (
                  p.patientName
                )}
              </span>
            )}
          </>
        }
        actions={
          p.canEdit && ACTIONS[p.status].length > 0 ? (
            <LifecycleActions plan={p} disabled={!writable} onRun={(a, label) => act(() => carePlanService.lifecycle(p.id, a), `${label}: done`)} />
          ) : undefined
        }
      />

      <div className="grid gap-4">
        {conflict && (
          <Alert variant="warning" role="alert">
            <RefreshCw aria-hidden />
            <AlertTitle>This plan was changed by someone else</AlertTitle>
            <AlertDescription>
              <p>Your change was not saved, so nothing was overwritten. Reload to see the latest version, then try again.</p>
              <Button size="sm" variant="outline" className="mt-2" onClick={reload}>
                <RefreshCw aria-hidden /> Reload latest version
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {!isPatient && blocked && <TreatmentConsentBanner document={blocked} />}
        {!isPatient && p.status === 'DRAFT' && (
          <Alert variant="info">
            <AlertTitle>Draft — not visible to the patient</AlertTitle>
            <AlertDescription>Add goals and tasks, then activate the plan to share it with the patient.</AlertDescription>
          </Alert>
        )}
        {isPatient && p.status === 'ON_HOLD' && (
          <Alert variant="info">
            <AlertTitle>This plan is paused</AlertTitle>
            <AlertDescription>
              Your care team has put this plan on hold. Tasks can't be updated until they resume it.
            </AlertDescription>
          </Alert>
        )}
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 gap-8">
          <Section title="About this plan" card>
            <p className="text-sm leading-relaxed whitespace-pre-line text-pretty">
              {p.description || <span className="text-muted-foreground">No description was added to this plan.</span>}
            </p>
          </Section>

          <Section
            title="Tasks"
            description={isPatient ? 'Tasks assigned to you can be started and marked done while the plan is active.' : undefined}
            actions={p.canEdit && isActive ? <AddTaskDialog planId={p.id} onAdded={() => plan.refresh(true)} disabled={!writable} /> : undefined}
          >
            {p.tasks.length === 0 ? (
              <EmptyState compact title="No tasks yet" description={p.canEdit ? 'Add a task once the plan is active.' : undefined} />
            ) : (
              <div className="grid gap-5">
                {groups.map((g) => (
                  <div key={g.key} className="grid gap-2">
                    <h3 className="type-overline text-muted-foreground">
                      {g.label} <span className="tabular">· {g.tasks.length}</span>
                    </h3>
                    <TaskList
                      tasks={g.tasks}
                      hideOwner={isPatient && g.tasks.every((t) => t.owner === 'PATIENT')}
                      action={(t) =>
                        isPatient ? (
                          isActive ? <PatientTaskActions task={t} onStart={patientStart} onComplete={patientComplete} /> : null
                        ) : p.canEdit && isActive ? (
                          <ClinicianTaskMenu
                            task={t}
                            disabled={!writable}
                            onChange={(status) => act(() => carePlanService.updateTask(t.id, { status }), 'Task updated')}
                          />
                        ) : null
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>

        <aside className="grid gap-6">
          <Section title="Progress" card headingLevel={2}>
            <PlanProgress completed={p.progress.completed} total={p.progress.total} />
            <dl className="mt-4 grid gap-2 border-t pt-4 text-sm">
              {p.authorName && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Created by</dt>
                  <dd className="text-right font-medium">{p.authorName}</dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Last updated</dt>
                <dd className="text-right">{formatRelative(p.updatedAt)}</dd>
              </div>
            </dl>
          </Section>

          <Section
            title="Goals"
            card
           
            actions={
              p.canEdit && (p.status === 'DRAFT' || isActive) ? (
                <AddGoalDialog planId={p.id} onAdded={() => plan.refresh(true)} disabled={!writable} />
              ) : undefined
            }
          >
            {p.goals.length === 0 ? (
              <p className="text-sm text-muted-foreground">No goals yet.</p>
            ) : (
              <ul className="grid gap-4">
                {p.goals.map((g) => (
                  <GoalItem
                    key={g.id}
                    goal={g}
                    canEdit={p.canEdit}
                    disabled={!writable}
                    onChange={(status) => act(() => carePlanService.updateGoal(g.id, { status }), 'Goal updated')}
                  />
                ))}
              </ul>
            )}
          </Section>
        </aside>
      </div>
    </>
  );
}

function LifecycleActions({
  plan,
  disabled,
  onRun,
}: {
  plan: CarePlanDetail;
  disabled: boolean;
  onRun: (action: LifecycleAction, label: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState<LifecycleAction | null>(null);
  const run = async (a: LifecycleAction, label: string) => {
    setBusy(a);
    try {
      await onRun(a, label);
    } finally {
      setBusy(null);
    }
  };
  // Mirrors the API rule: a plan is completed only once every task is done or cancelled.
  const openTasks = plan.tasks.filter((t) => t.status === 'REQUESTED' || t.status === 'IN_PROGRESS').length;
  return (
    <>
      {ACTIONS[plan.status].map((def) => {
        if (def.action === 'complete' && openTasks > 0) {
          return (
            <Tooltip key={def.action}>
              <TooltipTrigger asChild>
                {/* A disabled button gets no pointer or focus events, so the wrapper carries the explanation. */}
                <span tabIndex={0} className="inline-flex rounded-md">
                  <Button size="sm" variant={def.variant} disabled>
                    {def.icon}
                    {def.label}
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>
                Complete or cancel the {openTasks} open task{openTasks === 1 ? '' : 's'} first
              </TooltipContent>
            </Tooltip>
          );
        }
        const button = (
          <Button
            key={def.action}
            size="sm"
            variant={def.variant}
            disabled={disabled || busy !== null}
            loading={!def.confirm && busy === def.action}
            onClick={def.confirm ? undefined : () => run(def.action, def.label)}
          >
            {def.icon}
            {def.label}
          </Button>
        );
        return def.confirm ? (
          <ConfirmDialog
            key={def.action}
            trigger={button}
            title={def.confirm.title}
            description={def.confirm.description}
            confirmLabel={def.confirm.confirmLabel}
            destructive={def.confirm.destructive}
            onConfirm={() => run(def.action, def.label)}
          />
        ) : (
          button
        );
      })}
    </>
  );
}

function GoalItem({
  goal,
  canEdit,
  disabled,
  onChange,
}: {
  goal: Goal;
  canEdit: boolean;
  disabled: boolean;
  onChange: (s: Goal['status']) => void;
}) {
  const next: Array<[Goal['status'], string]> =
    goal.status === 'ACTIVE'
      ? [
          ['COMPLETED', 'Mark achieved'],
          ['ON_HOLD', 'Put on hold'],
          ['CANCELLED', 'Cancel goal'],
        ]
      : goal.status === 'ON_HOLD'
        ? [
            ['ACTIVE', 'Resume'],
            ['CANCELLED', 'Cancel goal'],
          ]
        : [];
  return (
    <li className="flex items-start justify-between gap-2">
      <div className="flex min-w-0 gap-2.5">
        <Target className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-medium text-pretty">{goal.description}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <StatusBadge domain="goal" status={goal.status} size="sm" />
            {goal.targetDate && <span>Target {formatPlainDate(goal.targetDate)}</span>}
            {goal.priority && <span>{PRIORITY_LABEL[goal.priority] ?? goal.priority}</span>}
          </div>
        </div>
      </div>
      {canEdit && next.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon-sm"
              variant="ghost"
              disabled={disabled}
              aria-label={`Change status of goal ${goal.description}`}
            >
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Goal status</DropdownMenuLabel>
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
  disabled,
  onChange,
}: {
  task: CareTask;
  disabled: boolean;
  onChange: (s: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED') => void;
}) {
  const next: Array<['IN_PROGRESS' | 'COMPLETED' | 'CANCELLED', string]> =
    task.status === 'REQUESTED'
      ? [
          ['IN_PROGRESS', 'Mark in progress'],
          ['COMPLETED', 'Mark done'],
          ['CANCELLED', 'Cancel task'],
        ]
      : task.status === 'IN_PROGRESS'
        ? [
            ['COMPLETED', 'Mark done'],
            ['CANCELLED', 'Cancel task'],
          ]
        : [];
  if (!next.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon-sm" variant="ghost" disabled={disabled} aria-label={`Change status of task ${task.description}`}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Task status</DropdownMenuLabel>
        {next.map(([s, label]) => (
          <DropdownMenuItem
            key={s}
            onSelect={() => onChange(s)}
            className={s === 'CANCELLED' ? 'text-destructive focus:text-destructive' : undefined}
          >
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
