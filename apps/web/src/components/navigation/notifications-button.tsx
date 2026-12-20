import { Bell } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { notificationService } from '@/services/notification.service';

/**
 * Shortcut to the existing notifications inbox with the real unread count (re-checked on navigation). Only rendered
 * for roles whose portal has an inbox. No titles or content are fetched here — only the count.
 */
export function NotificationsButton({ to }: { to: string }) {
  const { pathname } = useLocation();
  const unread = useAsyncResource(`notifications:unread:${pathname}`, (s) =>
    notificationService.list(1, 1, true, s),
  );
  const count = unread.data?.unread ?? 0;
  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link to={to} aria-label={count > 0 ? `Notifications, ${count} unread` : 'Notifications'}>
        <Bell aria-hidden />
        {count > 0 && (
          <span
            className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] font-semibold text-primary-foreground tabular"
            aria-hidden
          >
            {count > 9 ? '9+' : count}
          </span>
        )}
      </Link>
    </Button>
  );
}
