import { ClipboardCheck, UserPlus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { UserAvatar } from '@/components/common/user-avatar';
import { DataTable } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { SearchInput } from '@/components/forms/search-input';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOnboardingQueue } from '@/hooks/use-onboarding';
import { formatDateTime, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { OnboardingStatus, QueueFilter } from '@/types/onboarding';

type Filter = QueueFilter | 'ALL';
const FILTERS: Array<[Filter, string]> = [
  ['AWAITING_REVIEW', 'Awaiting review'],
  ['READY_FOR_ACTIVATION', 'Ready to activate'],
  ['CONSENT_PENDING', 'Consent pending'],
  ['AWAITING_PATIENT', 'Awaiting patient'],
  ['ACTIVE', 'Active'],
  ['CLOSED', 'Closed'],
  ['ALL', 'All'],
];
const DEFAULT_FILTER: Filter = 'AWAITING_REVIEW';
const isFilter = (v: string | null): v is Filter => FILTERS.some(([f]) => f === v);

/** Who needs to act next on a case, so the queue reads as a to-do list. */
function waitingOn(status: OnboardingStatus): { who: 'coordinator' | 'patient' | 'none'; text: string } {
  switch (status) {
    case 'IDENTITY_REVIEW_PENDING':
      return { who: 'coordinator', text: 'Review identity' };
    case 'READY_FOR_ACTIVATION':
      return { who: 'coordinator', text: 'Activate patient' };
    case 'INVITED':
      return { who: 'patient', text: 'Accept invitation' };
    case 'EMAIL_PENDING':
      return { who: 'patient', text: 'Verify email' };
    case 'EMAIL_VERIFIED':
    case 'INFORMATION_PENDING':
      return { who: 'patient', text: 'Submit information' };
    case 'CONSENT_PENDING':
      return { who: 'patient', text: 'Decide on consent' };
    default:
      return { who: 'none', text: '—' };
  }
}

export function OnboardingQueuePage({ basePath = '/coordinator' }: { basePath?: string }) {
  const { activeMembership } = useAuth();
  const [params, setParams] = useSearchParams();
  const rawFilter = params.get('filter');
  const filter: Filter = isFilter(rawFilter) ? rawFilter : DEFAULT_FILTER;
  const search = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const pageSize = 20;
  const queue = useOnboardingQueue({
    organizationId: activeMembership?.organizationId,
    filter: filter === 'ALL' ? undefined : filter,
    search,
    page,
    pageSize,
  });

  /** Filters live in the URL so dashboard links, refreshes and the back button all land on the same view. */
  const update = (patch: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v === null || v === '') next.delete(k);
          else next.set(k, v);
        }
        if (!('page' in patch)) next.delete('page');
        return next;
      },
      { replace: true },
    );

  return (
    <>
      <PageHeader
        title="Onboarding queue"
        description="Patients moving through invitation, information, identity review, consent and activation."
        actions={
          <Button asChild>
            <Link to={`${basePath}/invitations`}>
              <UserPlus aria-hidden /> Invite a patient
            </Link>
          </Button>
        }
      />
      <Tabs value={filter} onValueChange={(v) => update({ filter: v === DEFAULT_FILTER ? null : v })} className="mb-4">
        <TabsList className="h-auto max-w-full flex-wrap justify-start" aria-label="Onboarding stage">
          {FILTERS.map(([value, label]) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <DataTable
        caption="Onboarding cases"
        toolbar={
          <FilterBar active={search !== ''} onReset={() => update({ q: null })}>
            <SearchInput value={search} onChange={(v) => update({ q: v })} placeholder="Search name or email" label="Search cases" />
          </FilterBar>
        }
        columns={[
          {
            header: 'Patient',
            cell: (r) => (
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar name={r.patientName} size="sm" />
                <div className="min-w-0">
                  <Link className="font-medium underline-offset-4 hover:text-primary hover:underline" to={`${basePath}/onboarding/${r.id}`}>
                    {r.patientName}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">{r.email}</p>
                </div>
              </div>
            ),
          },
          { header: 'Stage', cell: (r) => <StatusBadge domain="onboarding" status={r.status} size="sm" /> },
          {
            header: 'Waiting on',
            cell: (r) => {
              const w = waitingOn(r.status);
              return w.who === 'none' ? (
                <span className="text-subtle-foreground">—</span>
              ) : (
                <span className={cn('text-sm', w.who === 'coordinator' ? 'font-medium text-foreground' : 'text-muted-foreground')}>
                  {w.who === 'coordinator' ? 'You' : 'Patient'} · {w.text}
                </span>
              );
            },
            className: 'hidden md:table-cell',
          },
          {
            header: 'Submitted',
            cell: (r) =>
              r.submittedAt ? (
                <span className="whitespace-nowrap tabular">{formatDateTime(r.submittedAt)}</span>
              ) : (
                <span className="text-subtle-foreground">Not yet</span>
              ),
            className: 'hidden lg:table-cell',
          },
          {
            header: 'Last update',
            cell: (r) => (
              <time dateTime={r.updatedAt} title={formatDateTime(r.updatedAt)} className="whitespace-nowrap text-muted-foreground">
                {formatRelative(r.updatedAt)}
              </time>
            ),
            className: 'hidden sm:table-cell',
          },
        ]}
        rows={queue.data?.items}
        rowKey={(r) => r.id}
        loading={queue.loading}
        error={queue.error}
        onRetry={() => queue.refresh()}
        emptyIcon={ClipboardCheck}
        emptyTitle="No onboarding cases here"
        emptyDescription={search ? 'No cases match your search in this stage.' : 'Try another stage or invite a patient.'}
        pagination={
          queue.data ? { page, pageSize, total: queue.data.total, onPageChange: (p) => update({ page: String(p) }) } : undefined
        }
      />
    </>
  );
}
