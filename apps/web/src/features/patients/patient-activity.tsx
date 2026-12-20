import { useState } from 'react';
import { ROLE_LABEL } from '@/app/config/navigation';
import { StatusBadge } from '@/components/common/status-badge';
import { DataTable } from '@/components/data/data-table';
import { usePatientActivity } from '@/hooks/use-patients';
import { formatDateTime } from '@/lib/format';
import { actionLabel } from '@/lib/labels';
import type { Role } from '@/types/auth';

/** Audit-backed activity for one patient within the viewer's scope. Shows what happened and by which role, not clinical content. */
export function PatientActivity({ patientId }: { patientId: string }) {
  const [page, setPage] = useState(1);
  const activity = usePatientActivity(patientId, page);
  return (
    <DataTable
      caption="Patient activity"
      columns={[
        { header: 'When', cell: (a) => <span className="whitespace-nowrap tabular">{formatDateTime(a.occurredAt)}</span> },
        { header: 'Activity', cell: (a) => <span className="font-medium">{actionLabel(a.action)}</span> },
        {
          header: 'By',
          cell: (a) => a.actorRoles.map((r) => ROLE_LABEL[r as Role] ?? r).join(', ') || 'System',
          className: 'hidden sm:table-cell',
        },
        { header: 'Outcome', cell: (a) => <StatusBadge domain="auditOutcome" status={a.outcome} size="sm" /> },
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
