import { Check, ChevronDown, KeyRound, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { ROLE_LABEL } from '@/app/config/navigation';
import { PORTAL_BY_ROLE } from '@/app/router/guards';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

export function UserMenu() {
  const { user, activeMembership, setActiveMembership, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="gap-2 px-2" aria-label="Account menu">
          <Avatar className="size-8">
            <AvatarFallback className="bg-accent text-accent-foreground text-xs">
              {initials(user.fullName)}
            </AvatarFallback>
          </Avatar>
          <span className="hidden text-left text-sm leading-tight sm:block">
            <span className="block font-medium">{user.fullName}</span>
            {activeMembership && (
              <span className="block text-xs text-muted-foreground">
                {ROLE_LABEL[activeMembership.role]} · {activeMembership.organizationName}
              </span>
            )}
          </span>
          <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="font-normal">
          <span className="block text-sm font-medium">{user.fullName}</span>
          <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
        </DropdownMenuLabel>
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
                {ROLE_LABEL[m.role]} · {m.organizationName}
              </DropdownMenuItem>
            ))}
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/account/security')}>
          <KeyRound aria-hidden /> Account security
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={async () => {
            await logout();
            navigate('/login', { replace: true });
          }}
        >
          <LogOut aria-hidden /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
