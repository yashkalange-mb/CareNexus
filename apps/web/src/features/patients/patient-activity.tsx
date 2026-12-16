import { useState } from 'react';
import { StatusBadge } from '@/components/common/status-badge';
import { DataTable } from '@/components/data/data-table';
import { usePatientActivity } from '@/hooks/use-patients';
import { formatDateTime } from '@/lib/format';
import { actionLabel } from '@/lib/labels';

export function PatientActivity({ patientId }: { patientId: string }) {
  const [page, setPage] = useState(1);
  const activity = usePatientActivity(patientId, page);
  return (
    <DataTable
      caption="Activity"
      columns={[
        { header: 'When', cell: (a) => formatDateTime(a.occurredAt) },
        { header: 'Activity', cell: (a) => actionLabel(a.action) },
        {
          header: 'By',
          cell: (a) => a.actorRoles.map((r) => r.toLowerCase()).join(', '),
          className: 'hidden sm:table-cell',
        },
        {
          header: 'Outcome',
          cell: (a) => (
            <StatusBadge
              status={a.outcome === 'SUCCESS' ? 'ACCEPTED' : a.outcome === 'DENIED' ? 'DECLINED' : 'FAILED'}
            />
          ),
        },
      ]}
      rows={activity.data?.items}
      rowKey={(a) => a.id}
      loading={activity.loading}
      error={activity.error}
      onRetry={() => activity.refresh()}
      emptyTitle="No activity recorded"
      pagination={
        activity.data
          ? { page, pageSize: activity.data.pageSize, total: activity.data.total, onPageChange: setPage }
          : undefined
      }
    />
  );
}
