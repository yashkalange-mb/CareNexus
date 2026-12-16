import { Menu } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Outlet } from 'react-router';
import { NAVIGATION } from '@/app/config/navigation';
import { useAuth } from '@/app/providers/auth-context';
import { Brand } from '@/components/common/brand';
import { IntegrationBanner } from '@/components/feedback/integration-banner';
import { SidebarNav } from '@/components/navigation/sidebar-nav';
import { UserMenu } from '@/components/navigation/user-menu';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';

/** Shared shell for every portal: role-aware sidebar (desktop), sheet navigation (mobile), top bar. */
export function AppShell({ children }: { children?: ReactNode }) {
  const { activeMembership } = useAuth();
  const [open, setOpen] = useState(false);
  const items = activeMembership ? NAVIGATION[activeMembership.role] : [];

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-card focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar px-4 py-5 lg:flex">
        <Brand className="mb-8 px-2" />
        <SidebarNav items={items} />
      </aside>
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-card/95 px-4 backdrop-blur sm:px-6">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
                <Menu aria-hidden />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-4">
              <SheetHeader className="px-0">
                <SheetTitle>
                  <Brand />
                </SheetTitle>
              </SheetHeader>
              <SidebarNav items={items} onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
          <div className="flex-1" />
          <UserMenu />
        </header>
        <IntegrationBanner />
        <main id="main" className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
          {children ?? <Outlet />}
        </main>
      </div>
    </div>
  );
}
