import { NavLink } from 'react-router';
import type { NavGroup } from '@/app/config/navigation';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/** Grouped, role-aware navigation. When collapsed, labels move into tooltips and stay as accessible names. */
export function SidebarNav({
  groups,
  collapsed = false,
  onNavigate,
}: {
  groups: NavGroup[];
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Main" className="grid gap-5">
      {groups.map((group, gi) => (
        <div key={group.label ?? gi} className="grid gap-0.5">
          {group.label &&
            (collapsed ? (
              <span className="mx-auto mb-1 h-px w-5 bg-sidebar-border" aria-hidden />
            ) : (
              <p className="type-overline mb-1 px-3 text-sidebar-muted">{group.label}</p>
            ))}
          {group.items.map(({ label, to, icon: Icon, end }) => {
            const link = (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={onNavigate}
                aria-label={collapsed ? label : undefined}
                className={({ isActive }) =>
                  cn(
                    'group relative flex h-9 items-center gap-3 rounded-md text-sm font-medium transition-colors',
                    collapsed ? 'justify-center px-0' : 'px-3',
                    isActive
                      ? 'bg-sidebar-active text-sidebar-active-foreground'
                      : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span
                        className="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r-full bg-primary"
                        aria-hidden
                      />
                    )}
                    <Icon
                      className={cn(
                        'size-[1.05rem] shrink-0',
                        isActive ? 'text-primary' : 'text-sidebar-muted group-hover:text-sidebar-foreground',
                      )}
                      aria-hidden
                    />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </>
                )}
              </NavLink>
            );
            return collapsed ? (
              <Tooltip key={to} delayDuration={150}>
                <TooltipTrigger asChild>{link}</TooltipTrigger>
                <TooltipContent side="right">{label}</TooltipContent>
              </Tooltip>
            ) : (
              link
            );
          })}
        </div>
      ))}
    </nav>
  );
}
