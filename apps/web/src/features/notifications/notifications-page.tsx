import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/api-error';
import { notificationService } from '@/services/notification.service';

export function NotificationsPage() {
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const list = useAsyncResource(`notifications:${page}`, (s) => notificationService.list(page, pageSize, undefined, s));
  const markAll = async () => {
    try {
      await notificationService.markAllRead();
      list.refresh(true);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / pageSize)) : 1;
  return (
    <>
      <PageHeader
        title="Notifications"
        description="Updates from CareNexus. Emails never contain clinical details."
        actions={
          list.data?.unread ? (
            <Button variant="outline" onClick={markAll}>
              Mark all as read
            </Button>
          ) : undefined
        }
      />
      {list.loading && !list.data ? (
        <LoadingState rows={3} />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={() => list.refresh()} />
      ) : !list.data!.items.length ? (
        <EmptyState title="No notifications" />
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {list.data!.items.map((n) => (
            <li
              key={n.id}
              className={cn(
                'flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between',
                !n.read && 'bg-accent/40',
              )}
            >
              <div>
                <p className={cn('text-sm', !n.read && 'font-semibold')}>
                  {!n.read && <span className="sr-only">Unread: </span>}
                  {n.title}
                </p>
                <p className="text-sm text-muted-foreground">{n.message}</p>
                <p className="text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
              </div>
              <div className="flex gap-2">
                {n.link && (
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    onClick={() => !n.read && notificationService.markRead(n.id)}
                  >
                    <Link to={n.link}>Open</Link>
                  </Button>
                )}
                {!n.read && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await notificationService.markRead(n.id);
                      list.refresh(true);
                    }}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-end gap-2 text-sm">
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
    </>
  );
}
