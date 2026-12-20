import { Building2, Menu, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import { Suspense, useCallback, useState, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router';
import {
  INBOX_PATH,
  NAVIGATION,
  NAVIGATION_GROUPS,
  PATIENT_BOTTOM_NAV,
  PORTAL_LABEL,
  navItemFor,
} from '@/app/config/navigation';
import { useAuth } from '@/app/providers/auth-context';
import { Brand } from '@/components/common/brand';
import { ErrorBoundary } from '@/components/feedback/error-boundary';
import { IntegrationBanner } from '@/components/feedback/integration-banner';
import { FullPageLoader } from '@/components/feedback/page-states';
import { CommandPalette, useCommandPaletteShortcut } from '@/components/navigation/command-palette';
import { MobileBottomNav } from '@/components/navigation/mobile-bottom-nav';
import { NotificationsButton } from '@/components/navigation/notifications-button';
import { SidebarNav } from '@/components/navigation/sidebar-nav';
import { ThemeMenu } from '@/components/navigation/theme-menu';
import { UserMenu } from '@/components/navigation/user-menu';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { preferences } from '@/lib/preferences';
import { cn } from '@/lib/utils';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function OrganizationContext({ collapsed }: { collapsed?: boolean }) {
  const { activeMembership } = useAuth();
  if (!activeMembership) return null;
  const body = (
    <div
      className={cn(
        'flex items-center gap-2.5 rounded-lg border border-sidebar-border bg-card/60 text-sm',
        collapsed ? 'mx-auto size-9 justify-center' : 'px-2.5 py-2',
      )}
    >
      <Building2 className="size-4 shrink-0 text-sidebar-muted" aria-hidden />
      {collapsed ? (
        <span className="sr-only">Organization: {activeMembership.organizationName}</span>
      ) : (
        <span className="min-w-0 leading-tight">
          <span className="block text-[0.6875rem] text-sidebar-muted">Organization</span>
          <span className="block truncate font-medium">{activeMembership.organizationName}</span>
        </span>
      )}
    </div>
  );
  return collapsed ? (
    <Tooltip>
      <TooltipTrigger asChild>
        <div tabIndex={0} className="rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/35">
          {body}
        </div>
      </TooltipTrigger>
      <TooltipContent side="right">{activeMembership.organizationName}</TooltipContent>
    </Tooltip>
  ) : (
    body
  );
}

/** Shared shell for every portal: grouped role-aware sidebar, contextual top bar, mobile drawer and bottom bar. */
export function AppShell({ children }: { children?: ReactNode }) {
  const { activeMembership } = useAuth();
  const { pathname } = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => preferences.sidebarCollapsed());
  useCommandPaletteShortcut(setPaletteOpen);

  const role = activeMembership?.role;
  const groups = role ? NAVIGATION_GROUPS[role] : [];
  const current = role ? navItemFor(role, pathname) : undefined;
  const inbox = role ? INBOX_PATH[role] : undefined;
  const bottomNav =
    role === 'PATIENT' ? NAVIGATION.PATIENT.filter((i) => PATIENT_BOTTOM_NAV.includes(i.to)) : undefined;

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      preferences.setSidebarCollapsed(!c);
      return !c;
    });
  }, []);

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#main"
        className="sr-only z-[60] focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:rounded-md focus:bg-elevated focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg"
      >
        Skip to content
      </a>

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out lg:flex',
          collapsed ? 'w-[4.25rem]' : 'w-64',
        )}
      >
        <div className={cn('flex h-14 items-center', collapsed ? 'justify-center' : 'justify-between px-4')}>
          <Brand compact={collapsed} />
          {!collapsed && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={toggleCollapsed}
              aria-label="Collapse sidebar"
              className="text-sidebar-muted"
            >
              <PanelLeftClose aria-hidden />
            </Button>
          )}
        </div>
        <div className={cn('pb-3', collapsed ? 'px-2' : 'px-3')}>
          <OrganizationContext collapsed={collapsed} />
        </div>
        <div className={cn('flex-1 overflow-y-auto py-2', collapsed ? 'px-2' : 'px-3')}>
          <SidebarNav groups={groups} collapsed={collapsed} />
        </div>
        <div className={cn('grid gap-1 border-t border-sidebar-border p-2')}>
          {collapsed && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={toggleCollapsed}
                  aria-label="Expand sidebar"
                  className="mx-auto text-sidebar-muted"
                >
                  <PanelLeftOpen aria-hidden />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Expand sidebar</TooltipContent>
            </Tooltip>
          )}
          <UserMenu variant="sidebar" collapsed={collapsed} />
        </div>
      </aside>

      <div className={cn('transition-[padding] duration-200 ease-out', collapsed ? 'lg:pl-[4.25rem]' : 'lg:pl-64')}>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Open navigation"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu aria-hidden />
          </Button>
          <nav aria-label="Location" className="min-w-0 flex-1">
            <ol className="flex min-w-0 items-center gap-1.5 text-sm">
              {role && (
                <li className="hidden shrink-0 text-muted-foreground sm:block">
                  {PORTAL_LABEL[role]}
                  <span className="ml-1.5 text-subtle-foreground" aria-hidden>
                    /
                  </span>
                </li>
              )}
              <li className="truncate font-medium" aria-current="page">
                {current?.label ?? 'CareNexus'}
              </li>
            </ol>
          </nav>
          <Button
            variant="outline"
            onClick={() => setPaletteOpen(true)}
            className="hidden h-9 w-56 justify-start gap-2 px-3 font-normal text-muted-foreground shadow-none md:flex"
            aria-label="Search pages and actions"
            aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
          >
            <Search aria-hidden />
            <span className="flex-1 text-left">Search…</span>
            <kbd className="rounded border bg-surface-muted px-1.5 font-mono text-[0.625rem]">
              {isMac ? '⌘' : 'Ctrl'} K
            </kbd>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setPaletteOpen(true)}
            aria-label="Search pages and actions"
          >
            <Search aria-hidden />
          </Button>
          {inbox && <NotificationsButton to={inbox} />}
          <ThemeMenu />
          <div className="lg:hidden">
            <UserMenu />
          </div>
        </header>
        <IntegrationBanner />
        <main
          id="main"
          tabIndex={-1}
          className={cn(
            'mx-auto w-full max-w-7xl px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8',
            bottomNav && 'pb-24 lg:pb-8',
          )}
        >
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={<FullPageLoader />}>
              <div key={pathname} className="animate-page-in">
                {children ?? <Outlet />}
              </div>
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {bottomNav && <MobileBottomNav items={bottomNav} onMore={() => setDrawerOpen(true)} />}

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="w-[min(20rem,85vw)] gap-0 p-0">
          <SheetHeader className="border-b px-4 py-3">
            <SheetTitle>
              <Brand />
            </SheetTitle>
            <SheetDescription className="sr-only">Main navigation</SheetDescription>
          </SheetHeader>
          <div className="px-3 pt-3">
            <OrganizationContext />
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-4">
            <SidebarNav groups={groups} onNavigate={() => setDrawerOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}
