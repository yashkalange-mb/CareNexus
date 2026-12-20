import { Building2, CheckCircle2, Database, FileSearch, Mail, RefreshCw, RotateCw, Server, ServerCog, Workflow } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ROLE_LABEL } from '@/app/config/navigation';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { Section } from '@/components/common/section';
import { StatusBadge, Tag } from '@/components/common/status-badge';
import { DataTable } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { ErrorState } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { notifyError } from '@/lib/errors';
import { formatDateTime, formatNumber, formatRelative, formatTime } from '@/lib/format';
import {
  ACTION_LABEL,
  actionLabel,
  errorClassLabel,
  notificationKindLabel,
  outboxTypeLabel,
  READINESS_CHECK_LABEL,
  RESOURCE_LABEL,
} from '@/lib/labels';
import { humanize, statusLabel } from '@/lib/status';
import { cn } from '@/lib/utils';
import { adminService, type AuditEventRow } from '@/services/admin.service';
import { healthService } from '@/services/health.service';
import type { Role } from '@/types/auth';

/* ------------------------------------------------------------------ organizations */

export function OrganizationsPage() {
  const orgs = useAsyncResource('admin:orgs', (s) => adminService.organizations(s));
  return (
    <>
      <PageHeader
        title="Organizations"
        description="Organizations you administer. Data never crosses organization boundaries, and no clinical records are shown here."
      />
      {orgs.error ? (
        <ErrorState error={orgs.error} onRetry={() => orgs.refresh()} />
      ) : !orgs.data ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
      ) : orgs.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">You don't administer any organizations.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {orgs.data.map((o) => {
            const total = Object.values(o.memberCounts).reduce((n, v) => n + (v ?? 0), 0);
            return (
              <li key={o.id} className="rounded-xl border bg-card p-5 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground" aria-hidden>
                      <Building2 className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="type-card-title truncate">{o.name}</h2>
                      <p className="font-mono text-xs text-muted-foreground">{o.slug}</p>
                    </div>
                  </div>
                  <StatusBadge domain="organization" status={o.status} size="sm" />
                </div>
                <dl className="mt-5 grid grid-cols-2 gap-3 border-t pt-4 sm:grid-cols-4">
                  {(['PATIENT', 'CLINICIAN', 'COORDINATOR', 'ADMIN'] as Role[]).map((r) => (
                    <div key={r}>
                      <dt className="text-xs text-muted-foreground">{ROLE_LABEL[r]}s</dt>
                      <dd className="text-lg font-semibold tabular">{formatNumber(o.memberCounts[r] ?? 0)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">{formatNumber(total)} memberships in total</p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ audit */

/** Defence in depth: metadata is redacted by the API, but anything that looks like contact data or a secret is masked again. */
const SENSITIVE_KEY = /(email|phone|address|token|password|secret|otp|verification|birth|content|fullname|givenname|familyname)/i;

function formatMetaValue(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return JSON.stringify(v);
}

function AuditDetails({ e }: { e: AuditEventRow }) {
  const meta = Object.entries(e.metadata ?? {});
  const rows: Array<[string, ReactNode]> = [
    ['Action code', <code key="a" className="text-xs">{e.action}</code>],
    ['Resource', e.resourceType ? <code key="r" className="text-xs">{e.resourceType}/{e.resourceId ?? '—'}</code> : '—'],
    ['Policy decision', e.policyDecision ? <code key="p" className="text-xs">{e.policyDecision}</code> : '—'],
    ['Correlation ID', e.correlationId ? <code key="c" className="text-xs">{e.correlationId}</code> : '—'],
    ['Actor user ID', e.actorUserId ? <code key="u" className="text-xs">{e.actorUserId}</code> : 'System'],
  ];
  return (
    <div className="grid gap-4 py-1 md:grid-cols-2">
      <dl className="grid gap-1.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[9rem_minmax(0,1fr)] gap-2">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="break-all">{v}</dd>
          </div>
        ))}
      </dl>
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Metadata</p>
        {meta.length === 0 ? (
          <p className="text-sm text-subtle-foreground">None recorded</p>
        ) : (
          <dl className="grid gap-1.5 text-sm">
            {meta.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[9rem_minmax(0,1fr)] gap-2">
                <dt className="text-muted-foreground">{humanize(k)}</dt>
                <dd className="font-mono text-xs break-all">{SENSITIVE_KEY.test(k) ? '[redacted]' : formatMetaValue(v)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}

const ACTION_OPTIONS = Object.entries(ACTION_LABEL).sort((a, b) => a[1].localeCompare(b[1]));
const OUTCOMES = ['SUCCESS', 'DENIED', 'FAILURE'] as const;
const toIsoStart = (d: string) => new Date(`${d}T00:00:00`).toISOString();
const toIsoEnd = (d: string) => new Date(`${d}T23:59:59.999`).toISOString();

export function AuditPage() {
  const { activeMembership } = useAuth();
  const orgId = activeMembership?.organizationId;
  const [params, setParams] = useSearchParams();
  const outcome = params.get('outcome') ?? 'ALL';
  const action = params.get('action') ?? 'ALL';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const pageSize = 25;
  const events = useAsyncResource(
    `admin:audit:${orgId}:${outcome}:${action}:${from}:${to}:${page}`,
    (s) =>
      adminService.audit(
        {
          organizationId: orgId!,
          page,
          pageSize,
          outcome: outcome === 'ALL' ? undefined : outcome,
          action: action === 'ALL' ? undefined : action,
          from: from ? toIsoStart(from) : undefined,
          to: to ? toIsoEnd(to) : undefined,
        },
        s,
      ),
    { enabled: Boolean(orgId) },
  );
  const update = (patch: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (!v || v === 'ALL') next.delete(k);
          else next.set(k, v);
        }
        if (!('page' in patch)) next.delete('page');
        return next;
      },
      { replace: true },
    );
  const active = outcome !== 'ALL' || action !== 'ALL' || from !== '' || to !== '';
  const rangeInvalid = from !== '' && to !== '' && to < from;

  return (
    <>
      <PageHeader
        title="Audit events"
        description="Append-only record of security- and privacy-relevant actions. Events hold identifiers only — no clinical content or contact details."
      />
      <DataTable
        caption="Audit events"
        toolbar={
          <FilterBar active={active} onReset={() => setParams({}, { replace: true })} className="sm:items-end">
            <div className="grid gap-1">
              <Label htmlFor="audit-action" className="text-xs text-muted-foreground">
                Action
              </Label>
              <Select value={action} onValueChange={(v) => update({ action: v })}>
                <SelectTrigger id="audit-action" className="w-full sm:w-60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All actions</SelectItem>
                  {ACTION_OPTIONS.map(([code, label]) => (
                    <SelectItem key={code} value={code}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor="audit-outcome" className="text-xs text-muted-foreground">
                Outcome
              </Label>
              <Select value={outcome} onValueChange={(v) => update({ outcome: v })}>
                <SelectTrigger id="audit-outcome" className="w-full sm:w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All outcomes</SelectItem>
                  {OUTCOMES.map((o) => (
                    <SelectItem key={o} value={o}>
                      {statusLabel('auditOutcome', o)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor="audit-from" className="text-xs text-muted-foreground">
                From
              </Label>
              <Input id="audit-from" type="date" value={from} max={to || undefined} onChange={(e) => update({ from: e.target.value })} className="w-full sm:w-40" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="audit-to" className="text-xs text-muted-foreground">
                To
              </Label>
              <Input
                id="audit-to"
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => update({ to: e.target.value })}
                className="w-full sm:w-40"
                aria-invalid={rangeInvalid}
              />
            </div>
          </FilterBar>
        }
        columns={[
          {
            header: 'When',
            cell: (e) => (
              <time dateTime={e.occurredAt} className="whitespace-nowrap tabular">
                {formatDateTime(e.occurredAt)}
              </time>
            ),
          },
          { header: 'Action', cell: (e) => <span className="font-medium">{actionLabel(e.action)}</span> },
          { header: 'Outcome', cell: (e) => <StatusBadge domain="auditOutcome" status={e.outcome} size="sm" /> },
          {
            header: 'Resource',
            cell: (e) =>
              e.resourceType ? (
                <span className="text-muted-foreground">{e.resourceType}</span>
              ) : (
                <span className="text-subtle-foreground">—</span>
              ),
            className: 'hidden md:table-cell',
          },
          {
            header: 'Policy',
            cell: (e) => (e.policyDecision ? <code className="text-xs">{e.policyDecision}</code> : <span className="text-subtle-foreground">—</span>),
            className: 'hidden lg:table-cell',
          },
        ]}
        expanded={(e) => <AuditDetails e={e} />}
        expandLabel={(e) => `${actionLabel(e.action)}, ${formatDateTime(e.occurredAt)}`}
        rows={rangeInvalid ? [] : events.data?.items}
        rowKey={(e) => e.id}
        loading={!rangeInvalid && events.loading}
        error={events.error}
        onRetry={() => events.refresh()}
        emptyIcon={FileSearch}
        emptyTitle={rangeInvalid ? 'Check the date range' : active ? 'No events match these filters' : 'No audit events'}
        emptyDescription={rangeInvalid ? 'The "To" date must be on or after the "From" date.' : undefined}
        pagination={
          events.data && !rangeInvalid
            ? { page, pageSize, total: events.data.total, onPageChange: (p) => update({ page: String(p) }) }
            : undefined
        }
      />
    </>
  );
}

/* ------------------------------------------------------------------ notification delivery */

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
  const byKind = new Map<string, Record<string, number>>();
  for (const s of data.data?.summary ?? []) byKind.set(s.kind, { ...byKind.get(s.kind), [s.status]: s.count });
  return (
    <>
      <PageHeader
        title="Notification delivery"
        description="Email hand-off to the provider. “Sent” does not prove the recipient read it. Recipients and content are never shown."
      />
      {byKind.size > 0 && (
        <Section title="Last 30 days" className="mb-6">
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[...byKind.entries()].map(([kind, counts]) => (
              <li key={kind} className="rounded-xl border bg-card p-4 shadow-xs">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Mail className="size-4 text-muted-foreground" aria-hidden /> {notificationKindLabel(kind)}
                </p>
                <dl className="mt-3 flex gap-5 text-sm">
                  {(['SENT', 'PENDING', 'FAILED'] as const).map((st) => (
                    <div key={st}>
                      <dt className="text-xs text-muted-foreground">{statusLabel('delivery', st)}</dt>
                      <dd className={cn('text-lg font-semibold tabular', st === 'FAILED' && (counts[st] ?? 0) > 0 && 'text-destructive')}>
                        {formatNumber(counts[st] ?? 0)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <DataTable
        caption="Delivery attempts"
        columns={[
          { header: 'When', cell: (d) => <span className="whitespace-nowrap tabular">{formatDateTime(d.attemptedAt)}</span> },
          { header: 'Notification', cell: (d) => notificationKindLabel(d.kind) },
          { header: 'Channel', cell: (d) => humanize(d.channel), className: 'hidden sm:table-cell' },
          { header: 'Status', cell: (d) => <StatusBadge domain="delivery" status={d.status} size="sm" /> },
          {
            header: 'Error',
            cell: (d) => (d.errorClass ? errorClassLabel(d.errorClass) : <span className="text-subtle-foreground">—</span>),
            className: 'hidden md:table-cell',
          },
        ]}
        rows={data.data?.items}
        rowKey={(d) => d.id}
        loading={data.loading}
        error={data.error}
        onRetry={() => data.refresh()}
        emptyIcon={Mail}
        emptyTitle="No deliveries yet"
        pagination={data.data ? { page, pageSize, total: data.data.total, onPageChange: setPage } : undefined}
      />
    </>
  );
}

/* ------------------------------------------------------------------ system health */

type ServiceState = 'ok' | 'degraded' | 'down' | 'disabled' | 'unknown';

function ServiceTile({
  icon,
  name,
  description,
  status,
  explanation,
  loading,
}: {
  icon: ReactNode;
  name: string;
  description: string;
  status: string;
  explanation?: string;
  loading?: boolean;
}) {
  return (
    <li className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <span className="flex size-9 items-center justify-center rounded-lg bg-surface-muted text-muted-foreground [&_svg]:size-4" aria-hidden>
          {icon}
        </span>
        {loading ? <Skeleton className="h-5 w-16" /> : <StatusBadge domain="service" status={status} size="sm" />}
      </div>
      <div>
        <p className="font-medium">{name}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      {explanation && <p className="border-t pt-3 text-xs text-muted-foreground">{explanation}</p>}
    </li>
  );
}

const SERVICE_EXPLANATION: Partial<Record<ServiceState, string>> = {
  degraded: 'Reachable but not responding normally. Clinical screens may show “temporarily unavailable” until it recovers.',
  down: 'Not reachable. Features that depend on it are unavailable; other features keep working.',
  disabled: 'Not configured in this environment, so clinical features are unavailable by design.',
};

export function SystemHealthPage() {
  const { activeMembership } = useAuth();
  const orgId = activeMembership?.organizationId;
  // The check time is stamped when each response arrives, so "last checked" reflects real data, not render time.
  const readiness = useAsyncResource('admin:readiness', async (s) => ({ ...(await healthService.readiness(s)), checkedAt: new Date() }));
  const health = useAsyncResource(`admin:integration:${orgId}`, (s) => adminService.integrationHealth(orgId!, s), {
    enabled: Boolean(orgId),
  });
  const [retrying, setRetrying] = useState<string | null>(null);
  const refresh = () => {
    readiness.refresh(true);
    health.refresh(true);
  };
  const refreshing = readiness.loading || health.loading;
  const checks = readiness.data?.checks ?? {};
  const failedCount = health.data?.outbox.failed.length ?? 0;
  const outboxTypes = [...new Set((health.data?.outbox.counts ?? []).map((c) => c.type))];
  const countOf = (type: string, status: string) =>
    health.data?.outbox.counts.find((c) => c.type === type && c.status === status)?.count ?? 0;
  const linkTypes = [...new Set((health.data?.resourceLinks ?? []).map((l) => l.resourceType))];
  const linkCount = (type: string, status: string) =>
    health.data?.resourceLinks.find((l) => l.resourceType === type && l.syncStatus === status)?.count ?? 0;
  const linkStatuses = [...new Set((health.data?.resourceLinks ?? []).map((l) => l.syncStatus))];

  const retry = async (id: string) => {
    setRetrying(id);
    try {
      await adminService.retryOutbox(id, orgId!);
      toast.success('Retry scheduled', { description: 'The event will be processed again shortly. Refresh to see the result.' });
      health.refresh(true);
    } catch (err) {
      notifyError(err);
    } finally {
      setRetrying(null);
    }
  };

  return (
    <>
      <PageHeader
        title="System health"
        description="Technical diagnostics only — no secrets, configuration values or patient data."
        meta={
          readiness.data ? (
            <span className="text-sm text-muted-foreground" aria-live="polite">
              Last checked {formatTime(readiness.data.checkedAt)}
            </span>
          ) : undefined
        }
        actions={
          <Button variant="outline" onClick={refresh} loading={refreshing}>
            <RefreshCw aria-hidden /> Check again
          </Button>
        }
      />

      {readiness.error && !readiness.data ? (
        <ErrorState error={readiness.error} onRetry={() => readiness.refresh(true)} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <ServiceTile
            icon={<Server />}
            name="CareNexus API"
            description="Application readiness"
            status={readiness.data?.status ?? 'unknown'}
            loading={!readiness.data}
            explanation={readiness.data?.status === 'not_ready' ? 'One or more required services are unavailable.' : undefined}
          />
          <ServiceTile
            icon={<Database />}
            name={READINESS_CHECK_LABEL.database.label}
            description={READINESS_CHECK_LABEL.database.description}
            status={checks.database ?? 'unknown'}
            loading={!readiness.data}
            explanation={SERVICE_EXPLANATION[(checks.database as ServiceState) ?? 'unknown']}
          />
          <ServiceTile
            icon={<ServerCog />}
            name={READINESS_CHECK_LABEL.fhir.label}
            description={READINESS_CHECK_LABEL.fhir.description}
            status={checks.fhir ?? health.data?.fhir ?? 'unknown'}
            loading={!readiness.data}
            explanation={SERVICE_EXPLANATION[(checks.fhir as ServiceState) ?? 'unknown']}
          />
          <ServiceTile
            icon={<Workflow />}
            name="Outbox"
            description="FHIR synchronization and email delivery queue"
            status={!health.data ? 'unknown' : failedCount > 0 ? 'degraded' : 'ok'}
            loading={!health.data && !health.error}
            explanation={failedCount > 0 ? `${failedCount} event${failedCount === 1 ? '' : 's'} failed and can be retried below.` : undefined}
          />
        </ul>
      )}

      {health.error && !health.data ? (
        <div className="mt-8">
          <ErrorState error={health.error} onRetry={() => health.refresh(true)} />
        </div>
      ) : (
        <div className="mt-8 grid gap-8">
          <Section
            title="Failed integration events"
            description="Events that exhausted their automatic retries. Retrying re-queues the event; it never duplicates a record."
          >
            <DataTable
              caption="Failed outbox events"
              columns={[
                { header: 'Operation', cell: (e) => <span className="font-medium">{outboxTypeLabel(e.type)}</span> },
                { header: 'Error', cell: (e) => errorClassLabel(e.lastErrorClass) },
                { header: 'Attempts', cell: (e) => <span className="tabular">{e.attempts}</span>, className: 'hidden sm:table-cell' },
                {
                  header: 'Last attempt',
                  cell: (e) => <span className="whitespace-nowrap text-muted-foreground">{formatRelative(e.updatedAt)}</span>,
                  className: 'hidden md:table-cell',
                },
                {
                  header: 'Actions',
                  srOnlyHeader: true,
                  className: 'text-right',
                  cell: (e) => (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={retrying === e.id}
                      disabled={retrying !== null}
                      onClick={() => retry(e.id)}
                      aria-label={`Retry ${outboxTypeLabel(e.type)}`}
                    >
                      <RotateCw aria-hidden /> Retry
                    </Button>
                  ),
                },
              ]}
              rows={health.data?.outbox.failed}
              rowKey={(e) => e.id}
              loading={health.loading && !health.data}
              emptyIcon={CheckCircle2}
              emptyTitle="No failed events"
              emptyDescription="Every queued synchronization and email has been processed or is still in progress."
            />
          </Section>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Section title="Outbox queue" description="Current counts by operation and status." card>
              {!health.data ? (
                <Skeleton className="h-24" />
              ) : outboxTypes.length === 0 ? (
                <p className="text-sm text-muted-foreground">No events have been queued yet.</p>
              ) : (
                <div className="-mx-5 -mb-5 overflow-x-auto border-t">
                  <table className="w-full text-sm">
                    <caption className="sr-only">Outbox events by operation and status</caption>
                    <thead>
                      <tr className="text-xs text-muted-foreground">
                        <th scope="col" className="px-5 py-2 text-left font-medium">Operation</th>
                        {(['PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED'] as const).map((st) => (
                          <th key={st} scope="col" className="px-3 py-2 text-right font-medium">
                            {statusLabel('outbox', st)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y border-t">
                      {outboxTypes.map((t) => (
                        <tr key={t}>
                          <th scope="row" className="px-5 py-2.5 text-left font-medium">
                            {outboxTypeLabel(t)}
                          </th>
                          {(['PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED'] as const).map((st) => (
                            <td key={st} className={cn('px-3 py-2.5 text-right tabular', st === 'FAILED' && countOf(t, st) > 0 && 'font-semibold text-destructive')}>
                              {formatNumber(countOf(t, st))}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>

            <Section title="FHIR resource synchronization" description="Links between CareNexus records and Medplum resources." card>
              {!health.data ? (
                <Skeleton className="h-24" />
              ) : linkTypes.length === 0 ? (
                <p className="text-sm text-muted-foreground">No resources have been synchronized yet.</p>
              ) : (
                <div className="-mx-5 -mb-5 overflow-x-auto border-t">
                  <table className="w-full text-sm">
                    <caption className="sr-only">FHIR resource links by type and sync status</caption>
                    <thead>
                      <tr className="text-xs text-muted-foreground">
                        <th scope="col" className="px-5 py-2 text-left font-medium">Resource</th>
                        {linkStatuses.map((st) => (
                          <th key={st} scope="col" className="px-3 py-2 text-right font-medium">
                            {statusLabel('fhirSync', st)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y border-t">
                      {linkTypes.map((t) => (
                        <tr key={t}>
                          <th scope="row" className="px-5 py-2.5 text-left font-medium">
                            {RESOURCE_LABEL[t] ?? t}
                          </th>
                          {linkStatuses.map((st) => (
                            <td key={st} className="px-3 py-2.5 text-right tabular">
                              {formatNumber(linkCount(t, st))}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          </div>

          <Section title="Recent failed Medplum operations" description="Individual FHIR calls that failed, newest first. Payloads are never stored.">
            <DataTable
              caption="Failed operations"
              columns={[
                { header: 'When', cell: (o) => <span className="whitespace-nowrap tabular">{formatDateTime(o.createdAt)}</span> },
                { header: 'Operation', cell: (o) => <code className="text-xs">{o.operation}</code> },
                { header: 'Resource', cell: (o) => o.resourceType ?? '—', className: 'hidden sm:table-cell' },
                {
                  header: 'Error',
                  cell: (o) => (
                    <span>
                      {errorClassLabel(o.errorClass)}
                      {o.httpStatus && <Tag className="ml-2">HTTP {o.httpStatus}</Tag>}
                    </span>
                  ),
                },
              ]}
              rows={health.data?.recentFailedOperations}
              rowKey={(o) => `${o.createdAt}-${o.operation}`}
              loading={health.loading && !health.data}
              emptyIcon={CheckCircle2}
              emptyTitle="No failed operations"
            />
          </Section>
        </div>
      )}
    </>
  );
}
