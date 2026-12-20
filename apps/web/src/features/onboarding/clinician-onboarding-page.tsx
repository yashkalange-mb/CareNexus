import { UserCheck } from 'lucide-react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { UserAvatar } from '@/components/common/user-avatar';
import { DataTable } from '@/components/data/data-table';
import { useMyAssignedPatients } from '@/hooks/use-patients';
import { formatDate } from '@/lib/format';
import { RESPONSIBILITY_LABEL } from '@/lib/labels';
import { statusMeta } from '@/lib/status';

/** Read-only onboarding status for patients assigned to the clinician (reviews are performed by coordinators). */
export function ClinicianOnboardingPage() {
  const patients = useMyAssignedPatients();
  const rows = patients.data?.filter((p) => p.onboardingStatus && p.onboardingStatus !== 'ACTIVE');
  return (
    <>
      <PageHeader
        title="Onboarding status"
        description="Assigned patients who are still onboarding. Identity reviews and activation are handled by care coordinators."
      />
      <DataTable
        caption="Onboarding status of assigned patients"
        columns={[
          {
            header: 'Patient',
            cell: (p) => (
              <div className="flex items-center gap-3">
                <UserAvatar name={p.displayName} size="sm" />
                <Link to={`/clinician/patients/${p.patientProfileId}`} className="font-medium underline-offset-4 hover:text-primary hover:underline">
                  {p.displayName}
                </Link>
              </div>
            ),
          },
          { header: 'Onboarding', cell: (p) => <StatusBadge domain="onboarding" status={p.onboardingStatus!} size="sm" /> },
          {
            header: 'What’s happening',
            cell: (p) => <span className="text-muted-foreground">{statusMeta('onboarding', p.onboardingStatus!).hint ?? '—'}</span>,
            className: 'hidden lg:table-cell',
          },
          { header: 'Your role', cell: (p) => RESPONSIBILITY_LABEL[p.responsibility], className: 'hidden md:table-cell' },
          { header: 'Assigned since', cell: (p) => formatDate(p.since), className: 'hidden sm:table-cell' },
        ]}
        rows={rows}
        rowKey={(p) => p.patientProfileId}
        loading={patients.loading}
        error={patients.error}
        onRetry={() => patients.refresh()}
        emptyIcon={UserCheck}
        emptyTitle="No assigned patients are onboarding"
        emptyDescription="Patients assigned to you who are still completing onboarding will appear here."
      />
    </>
  );
}
