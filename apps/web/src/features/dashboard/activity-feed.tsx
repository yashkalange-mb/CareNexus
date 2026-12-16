import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { formatDateTime } from '@/lib/format';
import { actionLabel } from '@/lib/labels';
import { dashboardService } from '@/services/dashboard.service';

/** Scoped activity (coordinators: organization coordination; clinicians: their assigned patients). */
export function ActivityFeed({
  pageSize = 10,
  patientLinkBase,
  paginate = false,
}: {
  pageSize?: number;
  patientLinkBase: string;
  paginate?: boolean;
}) {
  const { activeMembership } = useAuth();
  const [page, setPage] = useState(1);
  const orgId = activeMembership?.organizationId;
  const feed = useAsyncResource(
    `activity:${orgId}:${page}:${pageSize}`,
    (s) => dashboardService.activity(orgId!, page, pageSize, s),
    { enabled: Boolean(orgId) },
  );
  if (feed.loading && !feed.data) return <LoadingState rows={3} />;
  if (feed.error) return <ErrorState error={feed.error} onRetry={() => feed.refresh()} />;
  if (!feed.data!.items.length) return <EmptyState title="No recent activity" />;
  const pages = Math.max(1, Math.ceil(feed.data!.total / pageSize));
  return (
    <div className="grid gap-3">
      <ol className="divide-y rounded-lg border bg-card">
        {feed.data!.items.map((a) => (
          <li
            key={a.id}
            className="flex flex-col gap-0.5 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <span>
              <span className="font-medium">{actionLabel(a.action)}</span>
              {a.detail && (
                <span className="text-muted-foreground"> · {String(a.detail).toLowerCase().replace(/_/g, ' ')}</span>
              )}
              {a.patientName && a.patientProfileId && (
                <>
                  {' '}
                  for{' '}
                  <Link to={`${patientLinkBase}/${a.patientProfileId}`} className="text-primary hover:underline">
                    {a.patientName}
                  </Link>
                </>
              )}
            </span>
            <span className="text-xs text-muted-foreground">
              {a.actorName} · {formatDateTime(a.occurredAt)}
            </span>
          </li>
        ))}
      </ol>
      {paginate && pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span>
            Page {page} of {pages}
          </span>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

export function ActivityPage({ patientLinkBase }: { patientLinkBase: string }) {
  return (
    <>
      <PageHeader
        title="Activity"
        description="Recent actions within your access scope. Clinical details are not shown here."
      />
      <ActivityFeed pageSize={25} patientLinkBase={patientLinkBase} paginate />
    </>
  );
}
