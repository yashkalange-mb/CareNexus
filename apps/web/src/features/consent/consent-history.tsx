import { History } from 'lucide-react';
import { StatusBadge } from '@/components/common/status-badge';
import { DataTable } from '@/components/data/data-table';
import { formatDateTime } from '@/lib/format';
import type { ConsentHistoryEntry } from '@/types/onboarding';

/** Append-only decision history: every acceptance, decline and withdrawal against a specific document version. */
export function ConsentHistoryTable({ history }: { history: ConsentHistoryEntry[] }) {
  return (
    <DataTable
      caption="Consent decision history"
      columns={[
        { header: 'When', cell: (h) => <span className="whitespace-nowrap tabular">{formatDateTime(h.decidedAt)}</span> },
        {
          header: 'Document',
          cell: (h) => (
            <span>
              <span className="font-medium">{h.documentTitle}</span>{' '}
              <span className="text-muted-foreground">v{h.version}</span>
            </span>
          ),
        },
        { header: 'Decision', cell: (h) => <StatusBadge domain="consentDecision" status={h.decision} size="sm" /> },
        {
          header: 'Recorded',
          cell: (h) => (h.actorIsPatient ? 'By patient, online' : 'By staff'),
          className: 'hidden md:table-cell',
        },
        { header: 'Policy', cell: (h) => h.policyVersion, className: 'hidden lg:table-cell' },
        {
          header: 'Note',
          cell: (h) => h.withdrawalReason ?? <span className="text-subtle-foreground">—</span>,
          className: 'hidden lg:table-cell',
        },
      ]}
      rows={history}
      rowKey={(h) => h.id}
      loading={false}
      emptyTitle="No consent decisions recorded"
      emptyIcon={History}
    />
  );
}
