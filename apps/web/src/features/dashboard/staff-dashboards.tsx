import {
  AlertTriangle,
  ClipboardCheck,
  ClipboardList,
  HeartPulse,
  ListChecks,
  MailWarning,
  ScrollText,
  ServerCog,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { dashboardService } from '@/services/dashboard.service';
import { ActivityFeed } from './activity-feed';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export function ClinicianDashboard() {
  const { activeMembership, user } = useAuth();
  const orgId = activeMembership?.organizationId;
  const data = useAsyncResource(`dash:clinician:${orgId}`, (s) => dashboardService.clinician(orgId!, s), {
    enabled: Boolean(orgId),
  });
  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user?.fullName ?? ''}`}
        description={`Your patients at ${activeMembership?.organizationName ?? ''}.`}
      />
      {data.error ? (
        <ErrorState error={data.error} onRetry={() => data.refresh()} />
      ) : !data.data ? (
        <LoadingState rows={2} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Assigned patients"
            value={data.data.assignedPatients}
            icon={Users}
            to="/clinician/patients"
          />
          <StatCard
            label="Active care plans"
            value={data.data.carePlansByStatus.ACTIVE ?? 0}
            icon={HeartPulse}
            to="/clinician/care-plans"
            hint={`${data.data.carePlansByStatus.DRAFT ?? 0} draft · ${data.data.carePlansByStatus.ON_HOLD ?? 0} on hold`}
          />
          <StatCard
            label="Open care-team tasks"
            value={data.data.openTasks.careTeam}
            icon={ListChecks}
            tone="attention"
            hint={`${data.data.openTasks.patient} open patient tasks`}
          />
          <StatCard
            label="Active patients without a plan"
            value={data.data.activePatientsWithoutPlan}
            icon={AlertTriangle}
            tone="attention"
            to="/clinician/patients"
          />
        </div>
      )}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Recent activity for your patients</CardTitle>
        </CardHeader>
        <CardContent>
          <ActivityFeed patientLinkBase="/clinician/patients" />
        </CardContent>
      </Card>
    </>
  );
}

export function CoordinatorDashboard() {
  const { activeMembership, user } = useAuth();
  const orgId = activeMembership?.organizationId;
  const data = useAsyncResource(`dash:coordinator:${orgId}`, (s) => dashboardService.coordinator(orgId!, s), {
    enabled: Boolean(orgId),
  });
  const q = data.data?.onboardingQueue;
  return (
    <>
      <PageHeader title={`${greeting()}, ${user?.fullName ?? ''}`} description="What needs your attention today." />
      {data.error ? (
        <ErrorState error={data.error} onRetry={() => data.refresh()} />
      ) : !data.data || !q ? (
        <LoadingState rows={2} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            label="Awaiting identity review"
            value={q.AWAITING_REVIEW}
            icon={ClipboardCheck}
            tone="attention"
            to="/coordinator/onboarding"
          />
          <StatCard
            label="Ready for activation"
            value={q.READY_FOR_ACTIVATION}
            icon={UserCheck}
            tone="attention"
            to="/coordinator/onboarding"
          />
          <StatCard label="Consent pending" value={q.CONSENT_PENDING} icon={ScrollText} to="/coordinator/onboarding" />
          <StatCard
            label="Awaiting patient"
            value={q.AWAITING_PATIENT}
            icon={ClipboardList}
            to="/coordinator/onboarding"
            hint={`${data.data.pendingInvitations} open invitations`}
          />
          <StatCard
            label="Invitation emails failed"
            value={data.data.failedInvitationDeliveries}
            icon={MailWarning}
            tone="attention"
            to="/coordinator/invitations"
          />
          <StatCard
            label="Active patients without a care team"
            value={data.data.activePatientsWithoutCareTeam}
            icon={UserX}
            tone="attention"
            to="/coordinator/care-team"
          />
        </div>
      )}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Recent coordination activity</CardTitle>
        </CardHeader>
        <CardContent>
          <ActivityFeed patientLinkBase="/coordinator/patients" />
        </CardContent>
      </Card>
    </>
  );
}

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
        title="Administration"
        description={`${activeMembership?.organizationName ?? ''} · accounts, configuration and system health. Clinical records are not accessible from this portal.`}
      />
      {data.error ? (
        <ErrorState error={data.error} onRetry={() => data.refresh()} />
      ) : !d ? (
        <LoadingState rows={2} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Staff members"
            value={(d.membersByRole.CLINICIAN ?? 0) + (d.membersByRole.COORDINATOR ?? 0) + (d.membersByRole.ADMIN ?? 0)}
            icon={Users}
            to="/admin/users"
            hint={`${d.membersByRole.CLINICIAN ?? 0} clinicians · ${d.membersByRole.COORDINATOR ?? 0} coordinators`}
          />
          <StatCard
            label="Patients"
            value={d.membersByRole.PATIENT ?? 0}
            icon={UserCheck}
            hint={`${d.usersByStatus.DISABLED ?? 0} disabled accounts`}
          />
          <StatCard label="Open invitations" value={d.pendingInvitations} icon={UserPlus} to="/admin/invitations" />
          <StatCard
            label="FHIR integration"
            value={d.fhir}
            icon={ServerCog}
            to="/admin/health"
            tone={d.fhir === 'ok' ? 'default' : 'attention'}
          />
          <StatCard
            label="Failed integration events"
            value={d.failedOutboxEvents}
            icon={AlertTriangle}
            tone="attention"
            to="/admin/health"
          />
          <StatCard
            label="Failed emails (7 days)"
            value={d.failedEmailDeliveries7d}
            icon={MailWarning}
            tone="attention"
            to="/admin/notifications"
          />
          <StatCard label="Denied requests (7 days)" value={d.deniedRequests7d} icon={ShieldAlert} to="/admin/audit" />
        </div>
      )}
    </>
  );
}
