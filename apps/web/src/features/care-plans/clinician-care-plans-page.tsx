import { useState } from 'react';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCarePlans } from '@/hooks/use-care-plans';
import type { CarePlanStatus } from '@/types/care-plans';
import { CarePlanCards } from './care-plan-list';

export function ClinicianCarePlansPage() {
  const { activeMembership } = useAuth();
  const [status, setStatus] = useState<CarePlanStatus | 'ALL'>('ACTIVE');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const plans = useCarePlans({
    organizationId: activeMembership?.organizationId,
    status: status === 'ALL' ? undefined : status,
    page,
    pageSize,
  });
  const pages = plans.data ? Math.max(1, Math.ceil(plans.data.total / pageSize)) : 1;
  return (
    <>
      <PageHeader
        title="Care plans"
        description="Plans for patients assigned to you. Create new plans from a patient's record."
      />
      <Tabs
        value={status}
        onValueChange={(v) => {
          setStatus(v as CarePlanStatus | 'ALL');
          setPage(1);
        }}
        className="mb-4"
      >
        <TabsList className="h-auto flex-wrap">
          {(['ACTIVE', 'DRAFT', 'ON_HOLD', 'COMPLETED', 'ALL'] as const).map((s) => (
            <TabsTrigger key={s} value={s}>
              {s === 'ALL' ? 'All' : s === 'ON_HOLD' ? 'On hold' : s.charAt(0) + s.slice(1).toLowerCase()}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {plans.loading && !plans.data ? (
        <LoadingState rows={3} />
      ) : plans.error ? (
        <ErrorState error={plans.error} onRetry={() => plans.refresh()} />
      ) : plans.data!.items.length === 0 ? (
        <EmptyState title="No care plans" description="Plans you create for your patients appear here." />
      ) : (
        <>
          <CarePlanCards plans={plans.data!.items} linkBase="/clinician/care-plans" showPatient />
          {pages > 1 && (
            <div className="mt-4 flex items-center justify-end gap-2 text-sm">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <span>
                Page {page} of {pages}
              </span>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
