import { Check, ChevronsUpDown, KeyRound, LogOut, Palette } from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ROLE_LABEL } from '@/app/config/navigation';
import { useAuth } from '@/app/providers/auth-context';
import { PORTAL_BY_ROLE } from '@/app/router/guards';
import { UserAvatar } from '@/components/common/user-avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { ThemeRadioItems } from './theme-menu';

/**
 * Account menu: identity, workspace (organization + role) switching, account security, appearance and sign out.
 * `variant="sidebar"` renders the full-width trigger used at the bottom of the desktop sidebar.
 */
export function UserMenu({ variant = 'compact', collapsed = false }: { variant?: 'compact' | 'sidebar'; collapsed?: boolean }) {
  const { user, activeMembership, setActiveMembership, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;

  const signOut = async () => {
    toast.dismiss();
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className={cn(
          'flex items-center gap-2.5 rounded-lg text-left transition-colors outline-none hover:bg-sidebar-accent focus-visible:ring-[3px] focus-visible:ring-ring/35',
          variant === 'sidebar' ? (collapsed ? 'mx-auto p-1' : 'w-full p-2') : 'p-1',
        )}
      >
        <UserAvatar name={user.fullName} size={variant === 'sidebar' && !collapsed ? 'md' : 'sm'} />
        {variant === 'sidebar' && !collapsed && (
          <>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-medium">{user.fullName}</span>
              {activeMembership && (
                <span className="block truncate text-xs text-sidebar-muted">{ROLE_LABEL[activeMembership.role]}</span>
              )}
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-sidebar-muted" aria-hidden />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={variant === 'sidebar' ? 'start' : 'end'}
        side={variant === 'sidebar' ? 'top' : 'bottom'}
        className="w-72"
      >
        <DropdownMenuLabel className="flex items-center gap-3 font-normal">
          <UserAvatar name={user.fullName} size="lg" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{user.fullName}</span>
            <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
          </span>
        </DropdownMenuLabel>
        {activeMembership && (
          <p className="px-2 pb-1.5 text-xs text-muted-foreground">
            {ROLE_LABEL[activeMembership.role]} · {activeMembership.organizationName}
          </p>
        )}
        {user.memberships.length > 1 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">Switch workspace</DropdownMenuLabel>
            {user.memberships.map((m) => (
              <DropdownMenuItem
                key={m.id}
                onSelect={() => {
                  setActiveMembership(m.id);
                  navigate(PORTAL_BY_ROLE[m.role]);
                }}
              >
                <Check className={m.id === activeMembership?.id ? 'opacity-100' : 'opacity-0'} aria-hidden />
                <span className="truncate">
                  {ROLE_LABEL[m.role]} · {m.organizationName}
                </span>
              </DropdownMenuItem>
            ))}
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/account/security')}>
          <KeyRound aria-hidden /> Account security
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Palette aria-hidden /> Appearance
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-44">
            <ThemeRadioItems />
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut}>
          <LogOut aria-hidden /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
