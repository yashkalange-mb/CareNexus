import { CornerDownLeft, KeyRound, LogOut, type LucideIcon, Monitor, Moon, Search, Sun } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { NAVIGATION_GROUPS } from '@/app/config/navigation';
import { useAuth } from '@/app/providers/auth-context';
import { useTheme } from '@/app/providers/theme-context';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export interface Command {
  id: string;
  label: string;
  group: string;
  icon: LucideIcon;
  keywords?: string;
  run: () => void;
}

/** Ranks commands: label prefix match, then word prefix, then substring in label/keywords/group. */
export function filterCommands(commands: Command[], query: string): Command[] {
  const q = query.trim().toLowerCase();
  if (!q) return commands;
  const score = (c: Command) => {
    const label = c.label.toLowerCase();
    if (label.startsWith(q)) return 0;
    if (label.split(/\s+/).some((w) => w.startsWith(q))) return 1;
    if (label.includes(q)) return 2;
    if (`${c.keywords ?? ''} ${c.group}`.toLowerCase().includes(q)) return 3;
    return -1;
  };
  return commands
    .map((c) => [c, score(c)] as const)
    .filter(([, s]) => s >= 0)
    .sort((a, b) => a[1] - b[1])
    .map(([c]) => c);
}

/** Opens on Cmd/Ctrl+K. Lists only destinations of the active role plus account actions — no patient search. */
export function useCommandPaletteShortcut(setOpen: (fn: (open: boolean) => boolean) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { activeMembership, logout } = useAuth();
  const { setPreference } = useTheme();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);

  const close = useCallback(() => {
    onOpenChange(false);
    setQuery('');
    setActive(0);
  }, [onOpenChange]);

  const commands = useMemo<Command[]>(() => {
    const role = activeMembership?.role;
    const nav: Command[] = role
      ? NAVIGATION_GROUPS[role].flatMap((g) =>
          g.items.map((item) => ({
            id: `nav:${item.to}`,
            label: item.label,
            group: 'Go to',
            icon: item.icon,
            keywords: `${g.label ?? ''} ${item.keywords ?? ''}`,
            run: () => navigate(item.to),
          })),
        )
      : [];
    return [
      ...nav,
      { id: 'theme:light', label: 'Use light theme', group: 'Appearance', icon: Sun, keywords: 'mode', run: () => setPreference('light') },
      { id: 'theme:dark', label: 'Use dark theme', group: 'Appearance', icon: Moon, keywords: 'mode night', run: () => setPreference('dark') },
      { id: 'theme:system', label: 'Match system theme', group: 'Appearance', icon: Monitor, keywords: 'mode auto', run: () => setPreference('system') },
      { id: 'account:security', label: 'Account security', group: 'Account', icon: KeyRound, keywords: 'password', run: () => navigate('/account/security') },
      {
        id: 'account:signout',
        label: 'Sign out',
        group: 'Account',
        icon: LogOut,
        keywords: 'log out logout',
        run: async () => {
          toast.dismiss();
          await logout();
          navigate('/login', { replace: true });
        },
      },
    ];
  }, [activeMembership?.role, navigate, setPreference, logout]);

  // Groups appear in the order of their best match; items keep their rank inside a group. `results` is flattened in
  // display order so arrow keys move through the list exactly as it is shown.
  const groups = useMemo(() => groupCommands(filterCommands(commands, query)), [commands, query]);
  const results = useMemo(() => groups.flatMap((g) => g.items.map(([c]) => c)), [groups]);
  const clamped = Math.min(active, Math.max(0, results.length - 1));

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${clamped}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [clamped]);

  const run = (c: Command | undefined) => {
    if (!c) return;
    close();
    c.run();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent
        showCloseButton={false}
        className="gap-0 overflow-hidden p-0 sm:top-[18%] sm:max-w-xl sm:translate-y-0"
        aria-describedby={`${listId}-desc`}
      >
        <DialogTitle className="sr-only">Command menu</DialogTitle>
        <DialogDescription id={`${listId}-desc`} className="sr-only">
          Type to filter pages and actions. Use the arrow keys to move and Enter to open.
        </DialogDescription>
        <div className="flex items-center gap-3 border-b px-4">
          <Search className="size-4 shrink-0 text-subtle-foreground" aria-hidden />
          <input
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={results[clamped] ? `${listId}-${clamped}` : undefined}
            aria-label="Search pages and actions"
            placeholder="Search pages and actions…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((clamped + 1) % Math.max(1, results.length));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((clamped - 1 + results.length) % Math.max(1, results.length));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                run(results[clamped]);
              }
            }}
            className="h-12 w-full bg-transparent text-[0.9375rem] outline-none placeholder:text-subtle-foreground"
          />
          <kbd className="hidden rounded border bg-surface-muted px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground sm:block">
            Esc
          </kbd>
        </div>
        <ul ref={listRef} id={listId} role="listbox" aria-label="Results" className="max-h-[min(60vh,24rem)] overflow-y-auto p-2">
          {results.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-muted-foreground" role="presentation">
              No pages or actions match “{query}”.
            </li>
          )}
          {groups.map(({ group, items }) => (
            <li key={group} role="presentation">
              <p className="type-overline px-3 pt-2 pb-1 text-subtle-foreground" aria-hidden>
                {group}
              </p>
              <ul role="group" aria-label={group}>
                {items.map(([c, i]) => (
                  <li
                    key={c.id}
                    id={`${listId}-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={i === clamped}
                    onMouseMove={() => setActive(i)}
                    onClick={() => run(c)}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm',
                      i === clamped ? 'bg-accent text-accent-foreground' : 'text-foreground',
                    )}
                  >
                    <c.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="flex-1 truncate">{c.label}</span>
                    {i === clamped && <CornerDownLeft className="size-3.5 text-subtle-foreground" aria-hidden />}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

/** Merges ranked commands into one block per group, numbered in display order. */
export function groupCommands(ranked: Command[]): Array<{ group: string; items: Array<[Command, number]> }> {
  const byGroup = new Map<string, Command[]>();
  for (const c of ranked) byGroup.set(c.group, [...(byGroup.get(c.group) ?? []), c]);
  let index = 0;
  return [...byGroup].map(([group, items]) => ({ group, items: items.map((c) => [c, index++] as [Command, number]) }));
}
