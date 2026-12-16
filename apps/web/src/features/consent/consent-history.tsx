import { StatusBadge } from '@/components/common/status-badge';
import { DataTable } from '@/components/data/data-table';
import { formatDateTime } from '@/lib/format';
import type { ConsentHistoryEntry } from '@/types/onboarding';

export function ConsentHistoryTable({ history }: { history: ConsentHistoryEntry[] }) {
  return (
    <DataTable
      caption="Consent decision history"
      columns={[
        { header: 'When', cell: (h) => formatDateTime(h.decidedAt) },
        { header: 'Document', cell: (h) => `${h.documentTitle} (v${h.version})` },
        { header: 'Decision', cell: (h) => <StatusBadge status={h.decision} /> },
        {
          header: 'Captured',
          cell: (h) => (h.actorIsPatient ? 'By patient, online' : 'By staff'),
          className: 'hidden md:table-cell',
        },
        { header: 'Policy', cell: (h) => h.policyVersion, className: 'hidden lg:table-cell' },
        { header: 'Note', cell: (h) => h.withdrawalReason ?? '', className: 'hidden lg:table-cell' },
      ]}
      rows={history}
      rowKey={(h) => h.id}
      loading={false}
      emptyTitle="No consent decisions recorded"
    />
  );
}
