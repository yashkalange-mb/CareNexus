import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  ClipboardList,
  HeartPulse,
  ListChecks,
  MailWarning,
  ServerCog,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { DistributionBar } from '@/components/common/distribution-bar';
import { MetricCard } from '@/components/common/metric-card';
import { PageHeader } from '@/components/common/page-header';
import { Section } from '@/components/common/section';
import { StatusBadge } from '@/components/common/status-badge';
import { DashboardSkeleton, ErrorState } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { formatNumber, formatRelative, formatToday, greeting } from '@/lib/format';
import { actionLabel } from '@/lib/labels';
import { statusLabel } from '@/lib/status';
import { cn } from '@/lib/utils';
import { adminService } from '@/services/admin.service';
import { dashboardService, type AdminDashboard as AdminData } from '@/services/dashboard.service';
import { ActivityFeed } from './activity-feed';

function StaffHeader({ description }: { description: string }) {
  const { user } = useAuth();
  return (
    <PageHeader
      eyebrow={formatToday()}
      title={`${greeting()}${user?.fullName ? `, ${user.fullName}` : ''}`}
      description={description}
    />
  );
}

export function ClinicianDashboard() {
  const { activeMembership } = useAuth();
  const orgId = activeMembership?.organizationId;
  const data = useAsyncResource(`dash:clinician:${orgId}`, (s) => dashboardService.clinician(orgId!, s), {
    enabled: Boolean(orgId),
  });
  const d = data.data;
  const plans = d?.carePlansByStatus;
  return (
    <>
      <StaffHeader description={`Your patients and care plans at ${activeMembership?.organizationName ?? 'your organization'}.`} />
      {data.error ? (
        <ErrorState error={data.error} onRetry={() => data.refresh()} />
      ) : !d || !plans ? (
        <DashboardSkeleton />
      ) : (
        <div className="grid gap-8">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Assigned patients" value={d.assignedPatients} icon={Users} to="/clinician/patients" />
            <MetricCard
              label="Active care plans"
              value={plans.ACTIVE ?? 0}
              icon={HeartPulse}
              to="/clinician/care-plans"
              hint={`${plans.DRAFT ?? 0} draft · ${plans.ON_HOLD ?? 0} on hold`}
            />
            <MetricCard
              label="Open care-team tasks"
              value={d.openTasks.careTeam}
              icon={ListChecks}
              attention
              hint={`${d.openTasks.patient} open patient tasks`}
            />
            <MetricCard
              label="Active patients without a plan"
              value={d.activePatientsWithoutPlan}
              icon={AlertTriangle}
              attention
              to="/clinician/patients"
              hint="Active patients assigned to you with no care plan yet"
            />
          </div>
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <Section title="Recent activity for your patients" card>
              <ActivityFeed patientLinkBase="/clinician/patients" />
            </Section>
            <div className="grid gap-6">
              <Section
                title="Care plans by status"
                description="Plans for patients assigned to you, right now."
                card
                actions={
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/clinician/care-plans">
                      View <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                }
              >
                <DistributionBar
                  label="Care plans by status"
                  emptyMessage="No care plans yet."
                  segments={[
                    { key: 'ACTIVE', label: statusLabel('carePlan', 'ACTIVE'), value: plans.ACTIVE ?? 0, colorClass: 'bg-chart-1' },
                    { key: 'DRAFT', label: statusLabel('carePlan', 'DRAFT'), value: plans.DRAFT ?? 0, colorClass: 'bg-chart-3' },
                    { key: 'ON_HOLD', label: statusLabel('carePlan', 'ON_HOLD'), value: plans.ON_HOLD ?? 0, colorClass: 'bg-chart-4' },
                    { key: 'COMPLETED', label: statusLabel('carePlan', 'COMPLETED'), value: plans.COMPLETED ?? 0, colorClass: 'bg-chart-2' },
                    { key: 'REVOKED', label: statusLabel('carePlan', 'REVOKED'), value: plans.REVOKED ?? 0, colorClass: 'bg-chart-6' },
                  ]}
                />
              </Section>
              <QuickLinks
                links={[
                  { to: '/clinician/patients', label: 'Open your patient list', icon: <Users /> },
                  { to: '/clinician/care-plans', label: 'Review care plans', icon: <ClipboardList /> },
                  { to: '/clinician/onboarding', label: 'Check onboarding status', icon: <UserCheck /> },
                ]}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function QuickLinks({ links }: { links: Array<{ to: string; label: string; icon: ReactNode }> }) {
  return (
    <Section title="Shortcuts" card>
      <ul className="-mx-2 grid">
        {links.map((l) => (
          <li key={l.to}>
            <Link
              to={l.to}
              className="group flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="text-muted-foreground [&_svg]:size-4" aria-hidden>
                {l.icon}
              </span>
              <span className="flex-1">{l.label}</span>
              <ArrowRight className="size-4 text-subtle-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** The onboarding pipeline as ordered stages; each stage opens the queue filtered to it. */
function Pipeline({
  stages,
}: {
  stages: Array<{ key: string; label: string; value: number; hint?: string; attention?: boolean }>;
}) {
  return (
    <ol className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-5">
      {stages.map((s, i) => (
        <li key={s.key} className="bg-card">
          <Link
            to={`/coordinator/onboarding?filter=${s.key}`}
            className="group flex h-full flex-col gap-1 p-4 transition-colors hover:bg-surface-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
          >
            <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span
                className={cn(
                  'flex size-5 items-center justify-center rounded-full text-[0.6875rem] tabular',
                  s.attention && s.value > 0 ? 'bg-warning-soft text-warning' : 'bg-muted',
                )}
                aria-hidden
              >
                {i + 1}
              </span>
              {s.label}
            </span>
            <span className="type-metric">{formatNumber(s.value)}</span>
            {s.hint && <span className="text-xs text-muted-foreground">{s.hint}</span>}
          </Link>
        </li>
      ))}
    </ol>
  );
}

export function CoordinatorDashboard() {
  const { activeMembership } = useAuth();
  const orgId = activeMembership?.organizationId;
  const data = useAsyncResource(`dash:coordinator:${orgId}`, (s) => dashboardService.coordinator(orgId!, s), {
    enabled: Boolean(orgId),
  });
  const q = data.data?.onboardingQueue;
  return (
    <>
      <StaffHeader description="Onboarding and care-team work that needs your attention." />
      {data.error ? (
        <ErrorState error={data.error} onRetry={() => data.refresh()} />
      ) : !data.data || !q ? (
        <DashboardSkeleton />
      ) : (
        <div className="grid gap-8">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Awaiting identity review"
              value={q.AWAITING_REVIEW}
              icon={ClipboardCheck}
              attention
              to="/coordinator/onboarding?filter=AWAITING_REVIEW"
            />
            <MetricCard
              label="Ready for activation"
              value={q.READY_FOR_ACTIVATION}
              icon={UserCheck}
              attention
              to="/coordinator/onboarding?filter=READY_FOR_ACTIVATION"
            />
            <MetricCard
              label="Active patients without a care team"
              value={data.data.activePatientsWithoutCareTeam}
              icon={UserX}
              attention
              to="/coordinator/care-team"
            />
            <MetricCard
              label="Invitation emails failed"
              value={data.data.failedInvitationDeliveries}
              icon={MailWarning}
              attention
              to="/coordinator/invitations"
            />
          </div>
          <Section
            title="Onboarding pipeline"
            description="Where each patient is in onboarding right now. Select a stage to open the queue."
          >
            <Pipeline
              stages={[
                {
                  key: 'AWAITING_PATIENT',
                  label: 'Awaiting patient',
                  value: q.AWAITING_PATIENT,
                  hint: `${data.data.pendingInvitations} open invitations`,
                },
                { key: 'AWAITING_REVIEW', label: 'In identity review', value: q.AWAITING_REVIEW, attention: true },
                { key: 'CONSENT_PENDING', label: 'Consent pending', value: q.CONSENT_PENDING },
                { key: 'READY_FOR_ACTIVATION', label: 'Ready to activate', value: q.READY_FOR_ACTIVATION, attention: true },
                { key: 'ACTIVE', label: 'Active', value: q.ACTIVE },
              ]}
            />
          </Section>
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <Section title="Recent coordination activity" card>
              <ActivityFeed patientLinkBase="/coordinator/patients" />
            </Section>
            <QuickLinks
              links={[
                { to: '/coordinator/invitations', label: 'Invite a patient', icon: <UserPlus /> },
                { to: '/coordinator/onboarding?filter=AWAITING_REVIEW', label: 'Review submitted details', icon: <ClipboardCheck /> },
                { to: '/coordinator/care-team', label: 'Assign care teams', icon: <Users /> },
              ]}
            />
          </div>
        </div>
      )}
    </>
  );
}

const ROLE_SEGMENTS: Array<{ key: 'PATIENT' | 'CLINICIAN' | 'COORDINATOR' | 'ADMIN'; label: string; colorClass: string }> = [
  { key: 'PATIENT', label: 'Patients', colorClass: 'bg-chart-1' },
  { key: 'CLINICIAN', label: 'Clinicians', colorClass: 'bg-chart-2' },
  { key: 'COORDINATOR', label: 'Coordinators', colorClass: 'bg-chart-3' },
  { key: 'ADMIN', label: 'Administrators', colorClass: 'bg-chart-5' },
];

export function AdminDashboard() {
  const { activeMembership } = useAuth();
  const orgId = activeMembership?.organizationId;
  const data = useAsyncResource(`dash:admin:${orgId}`, (s) => dashboardService.admin(orgId!, s), {
    enabled: Boolean(orgId),
  });
  const d = data.data;
  return (
    <>
      <PageHeader
        eyebrow={activeMembership?.organizationName}
        title="Administration"
        description="Accounts, configuration and system health. Clinical records are not accessible from this portal."
      />
      {data.error ? (
        <ErrorState error={data.error} onRetry={() => data.refresh()} />
      ) : !d ? (
        <DashboardSkeleton />
      ) : (
        <div className="grid gap-8">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Staff members"
              value={(d.membersByRole.CLINICIAN ?? 0) + (d.membersByRole.COORDINATOR ?? 0) + (d.membersByRole.ADMIN ?? 0)}
              icon={Users}
              to="/admin/users"
              hint={`${d.membersByRole.CLINICIAN ?? 0} clinicians · ${d.membersByRole.COORDINATOR ?? 0} coordinators`}
            />
            <MetricCard
              label="Patients"
              value={d.membersByRole.PATIENT ?? 0}
              icon={UserCheck}
              to="/admin/users"
              hint="Patient accounts in this organization"
            />
            <MetricCard label="Open invitations" value={d.pendingInvitations} icon={UserPlus} to="/admin/invitations" />
            <MetricCard
              label="Denied requests (7 days)"
              value={d.deniedRequests7d}
              icon={ShieldAlert}
              to="/admin/audit?outcome=DENIED"
              hint="Requests refused by authorization or consent policy"
            />
          </div>
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <SystemStatus d={d} />
            <Section title="People" description="Current memberships and account status." card>
              <div className="grid gap-6">
                <DistributionBar
                  label="Members by role"
                  segments={ROLE_SEGMENTS.map((r) => ({ ...r, value: d.membersByRole[r.key] ?? 0 }))}
                  emptyMessage="No members yet."
                />
                <div className="border-t pt-5">
                  <p className="mb-3 text-xs font-medium text-muted-foreground">Accounts by status</p>
                  <DistributionBar
                    label="Accounts by status"
                    segments={[
                      { key: 'ACTIVE', label: statusLabel('account', 'ACTIVE'), value: d.usersByStatus.ACTIVE ?? 0, colorClass: 'bg-success' },
                      {
                        key: 'PENDING_VERIFICATION',
                        label: statusLabel('account', 'PENDING_VERIFICATION'),
                        value: d.usersByStatus.PENDING_VERIFICATION ?? 0,
                        colorClass: 'bg-chart-4',
                      },
                      { key: 'DISABLED', label: statusLabel('account', 'DISABLED'), value: d.usersByStatus.DISABLED ?? 0, colorClass: 'bg-chart-6' },
                    ]}
                    emptyMessage="No accounts yet."
                  />
                </div>
              </div>
            </Section>
          </div>
          {orgId && <RecentAudit organizationId={orgId} />}
        </div>
      )}
    </>
  );
}

function StatusRow({ label, to, children }: { label: string; to: string; children: ReactNode }) {
  return (
    <li>
      <Link
        to={to}
        className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-surface-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
      >
        <span className="text-muted-foreground">{label}</span>
        <span className="flex items-center gap-2">{children}</span>
      </Link>
    </li>
  );
}

function CountBadge({ value, warnWhenPositive }: { value: number; warnWhenPositive?: boolean }) {
  const warn = warnWhenPositive && value > 0;
  return (
    <span className={cn('font-semibold tabular', warn ? 'text-destructive' : 'text-foreground')}>
      {formatNumber(value)}
      {warn && <span className="sr-only"> (needs attention)</span>}
    </span>
  );
}

function SystemStatus({ d }: { d: AdminData }) {
  return (
    <Section
      title="System status"
      description="Current integration and delivery state for this organization."
      card
      actions={
        <Button asChild variant="ghost" size="sm">
          <Link to="/admin/health">
            <ServerCog aria-hidden /> System health
          </Link>
        </Button>
      }
    >
      <ul className="-mx-5 -mb-5 divide-y border-t">
        <StatusRow label="Clinical data service (Medplum FHIR)" to="/admin/health">
          <StatusBadge domain="service" status={d.fhir} />
        </StatusRow>
        <StatusRow label="Failed integration events" to="/admin/health">
          <CountBadge value={d.failedOutboxEvents} warnWhenPositive />
        </StatusRow>
        <StatusRow label="Failed emails (7 days)" to="/admin/notifications">
          <CountBadge value={d.failedEmailDeliveries7d} warnWhenPositive />
        </StatusRow>
      </ul>
    </Section>
  );
}

/** Latest audit events for the organization (metadata stays on the audit page). */
function RecentAudit({ organizationId }: { organizationId: string }) {
  const audit = useAsyncResource(`dash:audit:${organizationId}`, (s) =>
    adminService.audit({ organizationId, page: 1, pageSize: 6 }, s),
  );
  return (
    <Section
      title="Recent audit activity"
      card
      actions={
        <Button asChild variant="ghost" size="sm">
          <Link to="/admin/audit">
            Audit events <ArrowRight aria-hidden />
          </Link>
        </Button>
      }
    >
      {audit.error ? (
        <ErrorState error={audit.error} onRetry={() => audit.refresh()} compact />
      ) : !audit.data ? (
        <div className="grid gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      ) : audit.data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No audit events recorded yet.</p>
      ) : (
        <ul className="-mx-5 -mb-5 divide-y border-t">
          {audit.data.items.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-2.5 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <StatusBadge domain="auditOutcome" status={e.outcome} size="sm" />
                <span className="truncate font-medium">{actionLabel(e.action)}</span>
              </span>
              <span className="text-xs text-muted-foreground">{formatRelative(e.occurredAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

