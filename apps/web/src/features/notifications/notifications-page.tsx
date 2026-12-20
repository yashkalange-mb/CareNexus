import { Bell, BellOff, CheckCheck, ChevronRight, ClipboardList, ShieldCheck, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/page-header';
import { Pagination } from '@/components/data/pagination';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { notifyError } from '@/lib/errors';
import { formatDateTime, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { notificationService, type AppNotification } from '@/services/notification.service';

function KindIcon({ kind }: { kind: string }) {
  const Icon = kind.startsWith('consent')
    ? ShieldCheck
    : kind.startsWith('onboarding')
      ? UserCheck
      : /care|task|goal|plan/i.test(kind)
        ? ClipboardList
        : Bell;
  return (
    <span
      className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-muted-foreground"
      aria-hidden
    >
      <Icon className="size-4" />
    </span>
  );
}

const PAGE_SIZE = 20;

export function NotificationsPage() {
  const [page, setPage] = useState(1);
  const [view, setView] = useState<'all' | 'unread'>('all');
  const unreadOnly = view === 'unread';
  const list = useAsyncResource(`notifications:${view}:${page}`, (s) =>
    notificationService.list(page, PAGE_SIZE, unreadOnly || undefined, s),
  );
  const [marking, setMarking] = useState(false);

  const markAll = async () => {
    setMarking(true);
    try {
      await notificationService.markAllRead();
      toast.success('All notifications marked as read');
      list.refresh(true);
    } catch (e) {
      notifyError(e);
    } finally {
      setMarking(false);
    }
  };

  const markOne = async (n: AppNotification) => {
    try {
      await notificationService.markRead(n.id);
      list.refresh(true);
    } catch (e) {
      notifyError(e);
    }
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Updates about your account and care. Emails we send never include clinical details."
        actions={
          list.data?.unread ? (
            <Button variant="outline" onClick={markAll} loading={marking}>
              <CheckCheck aria-hidden /> Mark all as read
            </Button>
          ) : undefined
        }
      />
      <Tabs
        value={view}
        onValueChange={(v) => {
          setView(v as 'all' | 'unread');
          setPage(1);
        }}
        className="mb-4"
      >
        <TabsList aria-label="Filter notifications">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="unread">
            Unread{list.data && list.data.unread > 0 ? ` (${list.data.unread})` : ''}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {list.loading && !list.data ? (
        <LoadingState rows={3} />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={() => list.refresh()} />
      ) : !list.data!.items.length ? (
        <EmptyState
          icon={BellOff}
          title={unreadOnly ? "You're all caught up" : 'No notifications'}
          description={unreadOnly ? 'There are no unread notifications.' : 'Updates will appear here when there are some.'}
        />
      ) : (
        <div className="grid gap-4">
          <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
            {list.data!.items.map((n) => (
              <li key={n.id} className={cn('relative flex gap-3 px-4 py-3.5', !n.read && 'bg-primary-soft/40')}>
                {!n.read && <span className="absolute inset-y-0 left-0 w-0.5 bg-primary" aria-hidden />}
                <KindIcon kind={n.kind} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className={cn('text-sm', n.read ? 'font-medium' : 'font-semibold')}>
                      {!n.read && <span className="sr-only">Unread: </span>}
                      {n.title}
                    </p>
                    <time dateTime={n.createdAt} title={formatDateTime(n.createdAt)} className="text-xs text-muted-foreground">
                      {formatRelative(n.createdAt)}
                    </time>
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{n.message}</p>
                  {(n.link || !n.read) && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {n.link && (
                        <Button asChild size="xs" variant="outline">
                          <Link to={n.link} onClick={() => !n.read && void notificationService.markRead(n.id).catch(() => undefined)}>
                            Open <ChevronRight aria-hidden />
                          </Link>
                        </Button>
                      )}
                      {!n.read && (
                        <Button size="xs" variant="ghost" onClick={() => markOne(n)}>
                          Mark as read
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={PAGE_SIZE} total={list.data!.total} onPageChange={setPage} />
        </div>
      )}
    </>
  );
}
