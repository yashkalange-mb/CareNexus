import { Link } from 'react-router';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { DataTable } from '@/components/data/data-table';
import { useMyAssignedPatients } from '@/hooks/use-patients';
import { formatDate } from '@/lib/format';

/** Read-only onboarding status for patients assigned to the clinician (reviews are performed by coordinators). */
export function ClinicianOnboardingPage() {
  const patients = useMyAssignedPatients();
  const rows = patients.data?.filter((p) => p.onboardingStatus && p.onboardingStatus !== 'ACTIVE');
  return (
    <>
      <PageHeader
        title="Onboarding reviews"
        description="Assigned patients who are still onboarding. Identity reviews and activation are performed by care coordinators."
      />
      <DataTable
        caption="Onboarding status of assigned patients"
        columns={[
          {
            header: 'Patient',
            cell: (p) => (
              <Link
                to={`/clinician/patients/${p.patientProfileId}`}
                className="font-medium text-primary hover:underline"
              >
                {p.displayName}
              </Link>
            ),
          },
          { header: 'Onboarding', cell: (p) => <StatusBadge status={p.onboardingStatus!} /> },
          { header: 'Assigned since', cell: (p) => formatDate(p.since), className: 'hidden sm:table-cell' },
        ]}
        rows={rows}
        rowKey={(p) => p.patientProfileId}
        loading={patients.loading}
        error={patients.error}
        onRetry={() => patients.refresh()}
        emptyTitle="No assigned patients are onboarding"
      />
    </>
  );
}
