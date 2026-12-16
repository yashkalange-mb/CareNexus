import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { DataTable } from '@/components/data/data-table';
import { SearchInput } from '@/components/forms/search-input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { usePatients } from '@/hooks/use-patients';
import { formatDateTime } from '@/lib/format';
import { RESPONSIBILITY_LABEL } from '@/lib/labels';

/** Server-side paginated directory. Clinicians automatically receive only their assigned patients. */
export function PatientDirectoryPage({
  basePath,
  title = 'Patients',
  description,
}: {
  basePath: string;
  title?: string;
  description?: string;
}) {
  const { activeMembership } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('ALL');
  const [sort, setSort] = useState<'name' | '-updated'>('name');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const patients = usePatients({
    organizationId: activeMembership?.organizationId,
    page,
    pageSize,
    search,
    status: status === 'ALL' ? undefined : status,
    sort,
  });

  return (
    <>
      <PageHeader title={title} description={description ?? 'Patients within your organization and access scope.'} />
      <DataTable
        caption="Patients"
        toolbar={
          <>
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search name or email"
            />
            <div className="flex gap-2">
              <Select
                value={status}
                onValueChange={(v) => {
                  setStatus(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-40" aria-label="Patient status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All statuses</SelectItem>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="ONBOARDING">Onboarding</SelectItem>
                  <SelectItem value="INACTIVE">Inactive</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sort} onValueChange={(v) => setSort(v as 'name' | '-updated')}>
                <SelectTrigger className="w-40" aria-label="Sort order">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="name">Name A–Z</SelectItem>
                  <SelectItem value="-updated">Recently updated</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </>
        }
        columns={[
          {
            header: 'Patient',
            cell: (r) => (
              <Link to={`${basePath}/${r.id}`} className="font-medium text-primary hover:underline">
                {r.displayName}
              </Link>
            ),
          },
          { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
          {
            header: 'Onboarding',
            cell: (r) => (r.onboardingStatus ? <StatusBadge status={r.onboardingStatus} /> : '—'),
            className: 'hidden md:table-cell',
          },
          {
            header: 'Care team',
            cell: (r) =>
              r.careTeam.length ? (
                r.careTeam
                  .map((m) => `${m.fullName} (${RESPONSIBILITY_LABEL[m.responsibility] ?? m.responsibility})`)
                  .join(', ')
              ) : (
                <span className="text-muted-foreground">Unassigned</span>
              ),
            className: 'hidden lg:table-cell',
          },
          { header: 'Updated', cell: (r) => formatDateTime(r.updatedAt), className: 'hidden sm:table-cell' },
        ]}
        rows={patients.data?.items}
        rowKey={(r) => r.id}
        loading={patients.loading}
        error={patients.error}
        onRetry={() => patients.refresh()}
        emptyTitle={search ? 'No matching patients' : 'No patients yet'}
        emptyDescription={
          activeMembership?.role === 'CLINICIAN' ? 'Only patients assigned to you appear here.' : undefined
        }
        pagination={patients.data ? { page, pageSize, total: patients.data.total, onPageChange: setPage } : undefined}
      />
    </>
  );
}
