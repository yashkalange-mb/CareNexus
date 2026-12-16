import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { DataTable } from '@/components/data/data-table';
import { SearchInput } from '@/components/forms/search-input';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOnboardingQueue } from '@/hooks/use-onboarding';
import { formatDateTime } from '@/lib/format';
import type { QueueFilter } from '@/types/onboarding';

const FILTERS: Array<[QueueFilter | 'ALL', string]> = [
  ['ALL', 'All'],
  ['AWAITING_PATIENT', 'Awaiting patient'],
  ['AWAITING_REVIEW', 'Awaiting review'],
  ['CONSENT_PENDING', 'Consent pending'],
  ['READY_FOR_ACTIVATION', 'Ready for activation'],
  ['CLOSED', 'Rejected / cancelled'],
];

export function OnboardingQueuePage({ basePath = '/coordinator' }: { basePath?: string }) {
  const { activeMembership } = useAuth();
  const [filter, setFilter] = useState<QueueFilter | 'ALL'>('AWAITING_REVIEW');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const queue = useOnboardingQueue({
    organizationId: activeMembership?.organizationId,
    filter: filter === 'ALL' ? undefined : filter,
    search,
    page,
    pageSize,
  });

  return (
    <>
      <PageHeader
        title="Onboarding queue"
        description="Patients moving through invitation, information, identity review, consent and activation."
        actions={
          <Button asChild>
            <Link to={`${basePath}/invitations`}>Invite a patient</Link>
          </Button>
        }
      />
      <DataTable
        caption="Onboarding cases"
        toolbar={
          <>
            <Tabs
              value={filter}
              onValueChange={(v) => {
                setFilter(v as QueueFilter | 'ALL');
                setPage(1);
              }}
            >
              <TabsList className="h-auto flex-wrap">
                {FILTERS.map(([value, label]) => (
                  <TabsTrigger key={value} value={value}>
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search name or email"
            />
          </>
        }
        columns={[
          {
            header: 'Patient',
            cell: (r) => (
              <Link className="font-medium text-primary hover:underline" to={`${basePath}/onboarding/${r.id}`}>
                {r.patientName}
              </Link>
            ),
          },
          {
            header: 'Email',
            cell: (r) => <span className="text-muted-foreground">{r.email}</span>,
            className: 'hidden md:table-cell',
          },
          { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
          { header: 'Submitted', cell: (r) => formatDateTime(r.submittedAt), className: 'hidden lg:table-cell' },
          { header: 'Last update', cell: (r) => formatDateTime(r.updatedAt), className: 'hidden sm:table-cell' },
        ]}
        rows={queue.data?.items}
        rowKey={(r) => r.id}
        loading={queue.loading}
        error={queue.error}
        onRetry={() => queue.refresh()}
        emptyTitle="No onboarding cases here"
        emptyDescription="Try another filter or invite a patient."
        pagination={queue.data ? { page, pageSize, total: queue.data.total, onPageChange: setPage } : undefined}
      />
    </>
  );
}
