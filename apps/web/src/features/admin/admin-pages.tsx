import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ROLE_LABEL } from '@/app/config/navigation';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { DataTable } from '@/components/data/data-table';
import { ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { formatDateTime } from '@/lib/format';
import { actionLabel } from '@/lib/labels';
import { adminService } from '@/services/admin.service';
import { errorMessage } from '@/services/api-error';
import { healthService } from '@/services/health.service';

export function OrganizationsPage() {
  const orgs = useAsyncResource('admin:orgs', (s) => adminService.organizations(s));
  return (
    <>
      <PageHeader
        title="Organizations"
        description="Organizations you administer. Data never crosses organization boundaries."
      />
      <DataTable
        caption="Organizations"
        columns={[
          { header: 'Name', cell: (o) => <span className="font-medium">{o.name}</span> },
          {
            header: 'Identifier',
            cell: (o) => <code className="text-xs">{o.slug}</code>,
            className: 'hidden sm:table-cell',
          },
          { header: 'Status', cell: (o) => <StatusBadge status={o.status} /> },
          {
            header: 'Members',
            cell: (o) =>
              Object.entries(o.memberCounts)
                .map(([r, n]) => `${n} ${ROLE_LABEL[r as keyof typeof ROLE_LABEL].toLowerCase()}`)
                .join(' · ') || '—',
          },
        ]}
        rows={orgs.data}
        rowKey={(o) => o.id}
        loading={orgs.loading}
        error={orgs.error}
        onRetry={() => orgs.refresh()}
        emptyTitle="No organizations"
      />
    </>
  );
}

export function AuditPage() {
  const { activeMembership } = useAuth();
  const orgId = activeMembership?.organizationId;
  const [outcome, setOutcome] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const events = useAsyncResource(
    `admin:audit:${orgId}:${outcome}:${page}`,
    (s) =>
      adminService.audit(
        { organizationId: orgId!, page, pageSize, outcome: outcome === 'ALL' ? undefined : outcome },
        s,
      ),
    { enabled: Boolean(orgId) },
  );
  return (
    <>
      <PageHeader
        title="Audit events"
        description="Append-only record of security- and privacy-relevant actions. Events contain identifiers only — no clinical content or contact details."
      />
      <DataTable
        caption="Audit events"
        toolbar={
          <Select
            value={outcome}
            onValueChange={(v) => {
              setOutcome(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-44" aria-label="Outcome filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All outcomes</SelectItem>
              <SelectItem value="SUCCESS">Success</SelectItem>
              <SelectItem value="FAILURE">Failure</SelectItem>
              <SelectItem value="DENIED">Denied</SelectItem>
            </SelectContent>
          </Select>
        }
        columns={[
          { header: 'When', cell: (e) => formatDateTime(e.occurredAt) },
          { header: 'Action', cell: (e) => <span title={e.action}>{actionLabel(e.action)}</span> },
          {
            header: 'Outcome',
            cell: (e) => (
              <StatusBadge
                status={e.outcome === 'SUCCESS' ? 'ACCEPTED' : e.outcome === 'DENIED' ? 'DECLINED' : 'FAILED'}
              />
            ),
          },
          {
            header: 'Resource',
            cell: (e) =>
              e.resourceType ? (
                <code className="text-xs">
                  {e.resourceType}/{e.resourceId?.slice(0, 8)}
                </code>
              ) : (
                '—'
              ),
            className: 'hidden md:table-cell',
          },
          { header: 'Policy', cell: (e) => e.policyDecision ?? '—', className: 'hidden lg:table-cell' },
          {
            header: 'Correlation',
            cell: (e) => <code className="text-xs">{e.correlationId?.slice(0, 8) ?? '—'}</code>,
            className: 'hidden xl:table-cell',
          },
        ]}
        rows={events.data?.items}
        rowKey={(e) => e.id}
        loading={events.loading}
        error={events.error}
        onRetry={() => events.refresh()}
        emptyTitle="No audit events"
        pagination={events.data ? { page, pageSize, total: events.data.total, onPageChange: setPage } : undefined}
      />
    </>
  );
}

export function NotificationStatusPage() {
  const { activeMembership } = useAuth();
  const orgId = activeMembership?.organizationId;
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const data = useAsyncResource(
    `admin:deliveries:${orgId}:${page}`,
    (s) => adminService.deliveries(orgId!, page, pageSize, s),
    { enabled: Boolean(orgId) },
  );
  return (
    <>
      <PageHeader
        title="Notification delivery"
        description="Email hand-off to the provider (SENT does not prove the recipient read it). Recipients and content are never shown."
      />
      {data.data && data.data.summary.length > 0 && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Last 30 days</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2 text-sm">
            {data.data.summary.map((s) => (
              <span key={`${s.kind}-${s.status}`} className="rounded-md border px-2 py-1">
                {s.kind}:{' '}
                <span className={s.status === 'FAILED' ? 'font-medium text-destructive' : ''}>
                  {s.count} {s.status.toLowerCase()}
                </span>
              </span>
            ))}
          </CardContent>
        </Card>
      )}
      <DataTable
        caption="Delivery attempts"
        columns={[
          { header: 'When', cell: (d) => formatDateTime(d.attemptedAt) },
          { header: 'Kind', cell: (d) => d.kind },
          { header: 'Channel', cell: (d) => d.channel.toLowerCase(), className: 'hidden sm:table-cell' },
          { header: 'Status', cell: (d) => <StatusBadge status={d.status} /> },
          { header: 'Error', cell: (d) => d.errorClass ?? '—', className: 'hidden md:table-cell' },
        ]}
        rows={data.data?.items}
        rowKey={(d) => d.id}
        loading={data.loading}
        error={data.error}
        onRetry={() => data.refresh()}
        emptyTitle="No deliveries yet"
        pagination={data.data ? { page, pageSize, total: data.data.total, onPageChange: setPage } : undefined}
      />
    </>
  );
}

export function SystemHealthPage() {
  const { activeMembership } = useAuth();
  const orgId = activeMembership?.organizationId;
  const readiness = useAsyncResource('admin:readiness', (s) => healthService.readiness(s));
  const health = useAsyncResource(`admin:integration:${orgId}`, (s) => adminService.integrationHealth(orgId!, s), {
    enabled: Boolean(orgId),
  });
  const refresh = () => {
    readiness.refresh(true);
    health.refresh(true);
  };
  return (
    <>
      <PageHeader
        title="System health"
        description="Technical diagnostics only — no secrets, configuration values or patient data."
        actions={
          <Button variant="outline" onClick={refresh}>
            <RefreshCw aria-hidden /> Refresh
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Application readiness</CardTitle>
          </CardHeader>
          <CardContent>
            {readiness.error ? (
              <ErrorState error={readiness.error} />
            ) : !readiness.data ? (
              <LoadingState rows={1} />
            ) : (
              <ul className="grid gap-2 text-sm">
                <li className="flex justify-between">
                  Overall <StatusBadge status={readiness.data.status === 'ready' ? 'ACTIVE' : 'FAILED'} />
                </li>
                {Object.entries(readiness.data.checks).map(([k, v]) => (
                  <li key={k} className="flex justify-between">
                    {k} <span className="font-mono text-xs">{v}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>FHIR resource synchronisation</CardTitle>
            <CardDescription>Links between CareNexus records and Medplum resources.</CardDescription>
          </CardHeader>
          <CardContent>
            {health.data?.resourceLinks.length ? (
              <ul className="grid gap-1 text-sm">
                {health.data.resourceLinks.map((l) => (
                  <li key={`${l.resourceType}-${l.syncStatus}`} className="flex justify-between">
                    {l.resourceType}{' '}
                    <span>
                      {l.count} {l.syncStatus.toLowerCase()}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                {health.loading ? 'Loading…' : 'No synchronised resources yet.'}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
      <section className="mt-6 grid gap-3" aria-labelledby="failed-h">
        <h2 id="failed-h" className="font-semibold">
          Failed integration events
        </h2>
        <DataTable
          caption="Failed outbox events"
          columns={[
            { header: 'Updated', cell: (e) => formatDateTime(e.updatedAt) },
            { header: 'Operation', cell: (e) => <code className="text-xs">{e.type}</code> },
            { header: 'Attempts', cell: (e) => e.attempts, className: 'hidden sm:table-cell' },
            { header: 'Error', cell: (e) => e.lastErrorClass ?? '—' },
            {
              header: 'Actions',
              cell: (e) => (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await adminService.retryOutbox(e.id, orgId!);
                      toast.success('Retry scheduled');
                      health.refresh(true);
                    } catch (err) {
                      toast.error(errorMessage(err));
                    }
                  }}
                >
                  Retry
                </Button>
              ),
            },
          ]}
          rows={health.data?.outbox.failed}
          rowKey={(e) => e.id}
          loading={health.loading}
          error={health.error}
          onRetry={() => health.refresh()}
          emptyTitle="No failed events"
        />
        <h2 className="mt-4 font-semibold">Recent failed Medplum operations</h2>
        <DataTable
          caption="Failed operations"
          columns={[
            { header: 'When', cell: (o) => formatDateTime(o.createdAt) },
            { header: 'Operation', cell: (o) => <code className="text-xs">{o.operation}</code> },
            { header: 'Error', cell: (o) => `${o.errorClass ?? '—'}${o.httpStatus ? ` (${o.httpStatus})` : ''}` },
          ]}
          rows={health.data?.recentFailedOperations}
          rowKey={(o) => `${o.createdAt}-${o.operation}`}
          loading={health.loading}
          emptyTitle="No failed operations"
        />
      </section>
    </>
  );
}
