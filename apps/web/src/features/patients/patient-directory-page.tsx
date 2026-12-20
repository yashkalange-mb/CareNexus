import { Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge, Tag } from '@/components/common/status-badge';
import { UserAvatar } from '@/components/common/user-avatar';
import { DataTable } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { SearchInput } from '@/components/forms/search-input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { usePatients } from '@/hooks/use-patients';
import { formatDateTime, formatRelative } from '@/lib/format';
import { RESPONSIBILITY_LABEL } from '@/lib/labels';
import type { DirectoryItem } from '@/types/patients';

function CareTeamCell({ team, highlightGaps }: { team: DirectoryItem['careTeam']; highlightGaps?: boolean }) {
  if (!team.length)
    return highlightGaps ? <Tag tone="warning">No care team</Tag> : <span className="text-subtle-foreground">Unassigned</span>;
  return (
    <ul className="grid gap-0.5">
      {team.map((m) => (
        <li key={`${m.fullName}-${m.responsibility}`} className="text-sm">
          {m.fullName} <span className="text-muted-foreground">· {RESPONSIBILITY_LABEL[m.responsibility] ?? m.responsibility}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Server-side searched, filtered, sorted and paginated directory. Clinicians automatically receive only their assigned
 * patients; nothing is fetched in bulk and filtered in the browser.
 */
export function PatientDirectoryPage({
  basePath,
  title = 'Patients',
  description,
  careTeamFocus = false,
}: {
  basePath: string;
  title?: string;
  description?: string;
  /** Care-team assignment view: care team shown prominently, active patients by default, gaps highlighted. */
  careTeamFocus?: boolean;
}) {
  const { activeMembership } = useAuth();
  const defaultStatus = careTeamFocus ? 'ACTIVE' : 'ALL';
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>(defaultStatus);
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
  const filtered = search !== '' || status !== defaultStatus || sort !== 'name';
  const isClinician = activeMembership?.role === 'CLINICIAN';

  return (
    <>
      <PageHeader title={title} description={description ?? 'Patients within your organization and access scope.'} />
      <DataTable
        caption={title}
        toolbar={
          <FilterBar
            active={filtered}
            onReset={() => {
              setSearch('');
              setStatus(defaultStatus);
              setSort('name');
              setPage(1);
            }}
          >
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search name or email"
              label="Search patients"
            />
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-40" aria-label="Patient status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="ONBOARDING">Onboarding</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={sort}
              onValueChange={(v) => {
                setSort(v as 'name' | '-updated');
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-44" aria-label="Sort order">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name">Name A–Z</SelectItem>
                <SelectItem value="-updated">Recently updated</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>
        }
        columns={[
          {
            header: 'Patient',
            cell: (r) => (
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar name={r.displayName} size="sm" />
                <div className="min-w-0">
                  <Link to={`${basePath}/${r.id}`} className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline">
                    {r.displayName}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">{r.email}</p>
                </div>
              </div>
            ),
          },
          { header: 'Status', cell: (r) => <StatusBadge domain="patient" status={r.status} size="sm" /> },
          {
            header: 'Onboarding',
            cell: (r) =>
              r.onboardingStatus ? (
                <StatusBadge domain="onboarding" status={r.onboardingStatus} size="sm" />
              ) : (
                <span className="text-subtle-foreground">—</span>
              ),
            className: careTeamFocus ? 'hidden xl:table-cell' : 'hidden md:table-cell',
          },
          {
            header: 'Care team',
            cell: (r) => <CareTeamCell team={r.careTeam} highlightGaps={careTeamFocus} />,
            className: careTeamFocus ? undefined : 'hidden lg:table-cell',
          },
          {
            header: 'Updated',
            cell: (r) => (
              <time dateTime={r.updatedAt} title={formatDateTime(r.updatedAt)} className="whitespace-nowrap text-muted-foreground">
                {formatRelative(r.updatedAt)}
              </time>
            ),
            className: 'hidden sm:table-cell',
          },
        ]}
        rows={patients.data?.items}
        rowKey={(r) => r.id}
        loading={patients.loading}
        error={patients.error}
        onRetry={() => patients.refresh()}
        emptyIcon={Users}
        emptyTitle={search ? 'No matching patients' : 'No patients yet'}
        emptyDescription={isClinician ? 'Only patients assigned to you appear here.' : undefined}
        pagination={patients.data ? { page, pageSize, total: patients.data.total, onPageChange: setPage } : undefined}
      />
    </>
  );
}
