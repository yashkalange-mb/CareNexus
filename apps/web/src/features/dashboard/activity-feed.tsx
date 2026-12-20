import { ClipboardList, KeyRound, ShieldCheck, ShieldX, UserCheck, UsersRound, Activity as ActivityIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { Timeline, type TimelineItem } from '@/components/common/timeline';
import { Pagination } from '@/components/data/pagination';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { formatDateTime, formatRelative } from '@/lib/format';
import { actionLabel } from '@/lib/labels';
import { humanize, statusLabel, type StatusDomain, type StatusTone } from '@/lib/status';
import { dashboardService, type ActivityEntry } from '@/services/dashboard.service';

/** Detail codes are rendered with the vocabulary of the action's domain, never as raw enums. */
function detailLabel(action: string, detail: string): string {
  const domain: StatusDomain | null = action.startsWith('onboarding')
    ? 'onboarding'
    : action.startsWith('consent')
      ? 'consentDecision'
      : action.startsWith('carePlan')
        ? 'carePlan'
        : action.startsWith('task')
          ? 'task'
          : action.startsWith('goal')
            ? 'goal'
            : null;
  return domain ? statusLabel(domain, detail) : humanize(detail);
}

function visual(action: string): { icon: React.ReactNode; tone: StatusTone } {
  if (action === 'consent.policy_denied' || action === 'authorization.denied') return { icon: <ShieldX />, tone: 'danger' };
  if (action.startsWith('consent')) return { icon: <ShieldCheck />, tone: 'primary' };
  if (action.startsWith('onboarding') || action.startsWith('invitation')) return { icon: <UserCheck />, tone: 'info' };
  if (action.startsWith('careTeam')) return { icon: <UsersRound />, tone: 'neutral' };
  if (/^(carePlan|goal|task)/.test(action)) return { icon: <ClipboardList />, tone: 'success' };
  if (action.startsWith('auth')) return { icon: <KeyRound />, tone: 'neutral' };
  return { icon: <ActivityIcon />, tone: 'neutral' };
}

export function toTimelineItem(a: ActivityEntry, patientLinkBase: string): TimelineItem {
  const v = visual(a.action);
  return {
    id: a.id,
    icon: v.icon,
    tone: v.tone,
    title: (
      <>
        {actionLabel(a.action)}
        {a.detail && <span className="font-normal text-muted-foreground"> · {detailLabel(a.action, String(a.detail))}</span>}
        {a.patientName && a.patientProfileId && (
          <>
            <span className="font-normal text-muted-foreground"> for </span>
            <Link to={`${patientLinkBase}/${a.patientProfileId}`} className="text-primary underline-offset-4 hover:underline">
              {a.patientName}
            </Link>
          </>
        )}
      </>
    ),
    meta: (
      <>
        {a.actorName} ·{' '}
        <time dateTime={a.occurredAt} title={formatDateTime(a.occurredAt)}>
          {formatRelative(a.occurredAt)}
        </time>
      </>
    ),
  };
}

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
  if (feed.loading && !feed.data) return <LoadingState rows={3} label="Loading activity" />;
  if (feed.error) return <ErrorState error={feed.error} onRetry={() => feed.refresh()} compact />;
  if (!feed.data!.items.length)
    return <EmptyState compact icon={ActivityIcon} title="No recent activity" description="Actions within your access scope will appear here." />;
  return (
    <div className="grid gap-5">
      <Timeline items={feed.data!.items.map((a) => toTimelineItem(a, patientLinkBase))} />
      {paginate && (
        <Pagination page={page} pageSize={pageSize} total={feed.data!.total} onPageChange={setPage} disabled={feed.loading} />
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
      <div className="rounded-xl border bg-card p-5 shadow-xs sm:p-6">
        <ActivityFeed pageSize={25} patientLinkBase={patientLinkBase} paginate />
      </div>
    </>
  );
}
