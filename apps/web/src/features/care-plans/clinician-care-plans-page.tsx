import { ClipboardList } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { Pagination } from '@/components/data/pagination';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCarePlans } from '@/hooks/use-care-plans';
import { statusLabel } from '@/lib/status';
import type { CarePlanStatus } from '@/types/care-plans';
import { CarePlanCards } from './care-plan-list';

const FILTERS = ['ACTIVE', 'DRAFT', 'ON_HOLD', 'COMPLETED', 'ALL'] as const;
type Filter = (typeof FILTERS)[number];

const EMPTY: Record<Filter, string> = {
  ACTIVE: 'No active care plans. Plans appear here once you activate a draft.',
  DRAFT: 'No drafts. Create a plan from a patient’s record.',
  ON_HOLD: 'No plans are on hold.',
  COMPLETED: 'No completed plans yet.',
  ALL: 'Plans you create for your patients appear here.',
};

export function ClinicianCarePlansPage() {
  const { activeMembership } = useAuth();
  const [status, setStatus] = useState<Filter>('ACTIVE');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const plans = useCarePlans({
    organizationId: activeMembership?.organizationId,
    status: status === 'ALL' ? undefined : (status as CarePlanStatus),
    page,
    pageSize,
  });
  return (
    <>
      <PageHeader
        title="Care plans"
        description="Plans for patients assigned to you. Create new plans from a patient's record."
      />
      <Tabs
        value={status}
        onValueChange={(v) => {
          setStatus(v as Filter);
          setPage(1);
        }}
        className="mb-5"
      >
        <TabsList className="h-auto max-w-full flex-wrap justify-start" aria-label="Filter by status">
          {FILTERS.map((s) => (
            <TabsTrigger key={s} value={s}>
              {s === 'ALL' ? 'All' : statusLabel('carePlan', s)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {plans.loading && !plans.data ? (
        <LoadingState rows={3} label="Loading care plans" />
      ) : plans.error ? (
        <ErrorState error={plans.error} onRetry={() => plans.refresh()} />
      ) : plans.data!.items.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No care plans" description={EMPTY[status]} />
      ) : (
        <div className="grid gap-4">
          <CarePlanCards plans={plans.data!.items} linkBase="/clinician/care-plans" showPatient />
          <Pagination page={page} pageSize={pageSize} total={plans.data!.total} onPageChange={setPage} disabled={plans.loading} />
        </div>
      )}
    </>
  );
}
