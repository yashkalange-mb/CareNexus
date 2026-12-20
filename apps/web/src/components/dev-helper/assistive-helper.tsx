import { Copy, Inbox, WandSparkles, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { currentIdentity, inboxUrl, prefillVisibleForm, type FilledField } from './prefill';

const SIZE = 48;
const MARGIN = 16;
const DRAG_THRESHOLD = 5;
const POSITION_KEY = 'carenexus.devHelper.position';

interface Point {
  x: number;
  y: number;
}

/** Keeps the button on screen; on small screens it also stays clear of the patient bottom navigation. */
function clamp(p: Point): Point {
  const bottomInset = window.innerWidth < 1024 ? 72 : 0;
  return {
    x: Math.min(Math.max(MARGIN, p.x), window.innerWidth - SIZE - MARGIN),
    y: Math.min(Math.max(MARGIN, p.y), window.innerHeight - SIZE - MARGIN - bottomInset),
  };
}

function initialPosition(): Point {
  try {
    const saved = JSON.parse(localStorage.getItem(POSITION_KEY) ?? 'null') as Point | null;
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) return clamp(saved);
  } catch {
    /* ignore a corrupt value */
  }
  return clamp({ x: window.innerWidth, y: window.innerHeight });
}

/**
 * A floating, draggable test helper (AssistiveTouch-style). It sits above every page, including public ones and open
 * dialogs, and fills the visible form with synthetic data. Rendered only in development or when
 * VITE_ENABLE_DEV_HELPER=true (see main.tsx).
 */
export function AssistiveHelper() {
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const [pos, setPos] = useState<Point>(initialPosition);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const drag = useRef<{ start: Point; origin: Point; moved: boolean } | null>(null);
  const justDragged = useRef(false);

  // Stay on screen when the window is resized or rotated.
  useLayoutEffect(() => {
    const onResize = () => setPos((p) => clamp(p));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const close = useCallback((refocus = false) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  }, []);

  // Close on a click outside or Escape. Capture phase, so it runs even where dialogs stop propagation.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close(true);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, close]);

  // ------------------------------------------------------------------ dragging

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { start: { x: e.clientX, y: e.clientY }, origin: pos, moved: false };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.start.x;
    const dy = e.clientY - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
      setOpen(false);
    }
    setPos(clamp({ x: d.origin.x + dx, y: d.origin.y + dy }));
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!d?.moved) return;
    justDragged.current = true;
    setDragging(false);
    // Snap to the nearest side edge, like AssistiveTouch, so it never rests over content in the middle.
    setPos((p) => {
      const snapped = clamp({ x: p.x + SIZE / 2 < window.innerWidth / 2 ? MARGIN : window.innerWidth, y: p.y });
      localStorage.setItem(POSITION_KEY, JSON.stringify(snapped));
      return snapped;
    });
  };
  // A drag ends with a click event too; only a real tap toggles the menu.
  const onClick = () => {
    if (justDragged.current) {
      justDragged.current = false;
      return;
    }
    setOpen((o) => !o);
  };

  // ------------------------------------------------------------------ actions

  const prefill = async () => {
    setBusy(true);
    close();
    try {
      // The helper's own controls are never filled. Looked up here (not via the ref) as this runs from a menu item.
      const { fields, email } = await prefillVisibleForm(document.querySelector('[data-dev-helper]'));
      if (fields.length === 0) {
        toast.info('Nothing to fill here', {
          description: 'Open a form or dialog first. Fields that already have a value are kept.',
        });
        return;
      }
      // Lists exactly what went into this form: an email or password appears only if the form had one.
      toast.success(`Filled ${fields.length} field${fields.length === 1 ? '' : 's'} with test data`, {
        description: <FilledSummary fields={fields} />,
        action: email
          ? { label: 'Open inbox', onClick: () => window.open(inboxUrl(email), '_blank', 'noopener') }
          : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const openInbox = () => {
    close();
    const identity = currentIdentity();
    if (identity) window.open(inboxUrl(identity.email), '_blank', 'noopener');
  };

  const copyEmail = async () => {
    close();
    const identity = currentIdentity();
    if (!identity) return;
    try {
      await navigator.clipboard.writeText(identity.email);
      toast.success('Test email copied', { description: identity.email });
    } catch {
      toast.info(identity.email);
    }
  };

  const identity = open ? currentIdentity() : null;
  const onRight = pos.x + SIZE / 2 > window.innerWidth / 2;
  const onBottom = pos.y + SIZE / 2 > window.innerHeight / 2;

  // Items name their action rather than hold the handler, so the handlers (which use refs) stay out of render data.
  const actions = { prefill, openInbox, copyEmail };
  const items: Array<{
    label: string;
    hint?: string;
    icon: ReactNode;
    action: keyof typeof actions;
    disabled?: boolean;
  }> = [
    { label: 'Prefill form', hint: 'Fill empty fields with test data', icon: <WandSparkles />, action: 'prefill' },
    {
      label: 'Open email inbox',
      hint: identity ? identity.email : 'Prefill a form with an email first',
      icon: <Inbox />,
      action: 'openInbox',
      disabled: !identity,
    },
    { label: 'Copy test email', icon: <Copy />, action: 'copyEmail', disabled: !identity },
  ];
  // The item nearest the button animates in first.
  const ordered = onBottom ? [...items].reverse() : items;

  return (
    <div
      ref={rootRef}
      data-dev-helper=""
      // Modal dialogs disable pointer events on <body> and close on outside presses; this keeps the helper usable
      // above an open dialog without dismissing it.
      className="pointer-events-auto fixed z-[60] select-none"
      style={{ left: pos.x, top: pos.y, transition: dragging ? 'none' : 'left 250ms ease-out, top 250ms ease-out' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        id={menuId}
        role="menu"
        aria-label="Test helper actions"
        aria-hidden={!open}
        className={cn(
          'absolute flex w-max flex-col gap-2',
          onRight ? 'right-0 items-end' : 'left-0 items-start',
          onBottom ? 'bottom-full mb-3' : 'top-full mt-3',
          !open && 'pointer-events-none',
        )}
      >
        {ordered.map((item, i) => {
          const delay = (onBottom ? ordered.length - 1 - i : i) * 40;
          return (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              tabIndex={open ? 0 : -1}
              disabled={item.disabled || busy}
              onClick={() => actions[item.action]()}
              style={{ transitionDelay: open ? `${delay}ms` : '0ms' }}
              className={cn(
                'flex max-w-[min(18rem,calc(100vw-2rem))] items-center gap-2.5 rounded-full border bg-elevated py-1.5 pr-4 pl-1.5 text-left text-sm shadow-lg transition-all duration-200 ease-out outline-none motion-reduce:transition-none',
                'hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:hover:bg-elevated disabled:[&>*]:opacity-50',
                onRight ? 'flex-row-reverse pr-1.5 pl-4 text-right' : '',
                open
                  ? 'translate-y-0 scale-100 opacity-100'
                  : cn('scale-90 opacity-0', onBottom ? 'translate-y-2' : '-translate-y-2'),
              )}
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-soft-foreground [&_svg]:size-4">
                {item.icon}
              </span>
              <span className="min-w-0">
                <span className="block font-medium text-foreground">{item.label}</span>
                {item.hint && <span className="block truncate text-xs text-muted-foreground">{item.hint}</span>}
              </span>
            </button>
          );
        })}
      </div>

      <button
        ref={buttonRef}
        type="button"
        aria-label={open ? 'Close test helper' : 'Open test helper'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onClick}
        style={{ width: SIZE, height: SIZE }}
        className={cn(
          'grid touch-none place-items-center rounded-full border border-primary-foreground/20 bg-primary text-primary-foreground shadow-lg ring-4 ring-primary/15 transition-[opacity,transform,box-shadow] duration-200 outline-none motion-reduce:transition-none',
          'hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-ring/50',
          open || dragging ? 'scale-105 opacity-100' : 'opacity-75',
          dragging ? 'cursor-grabbing shadow-xl' : 'cursor-pointer',
          busy && 'animate-pulse',
        )}
      >
        <span
          className={cn(
            'transition-transform duration-200 motion-reduce:transition-none [&_svg]:size-5',
            open && 'rotate-90',
          )}
        >
          {open ? <X aria-hidden /> : <WandSparkles aria-hidden />}
        </span>
      </button>
    </div>
  );
}

const MAX_ROWS = 6;

/** Shows dates the way people read them; the inputs themselves hold YYYY-MM-DD. */
function displayValue(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return value;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString(undefined, { dateStyle: 'medium' });
}

function FilledSummary({ fields }: { fields: FilledField[] }) {
  const shown = fields.slice(0, MAX_ROWS);
  return (
    <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs">
      {shown.map((f, i) => (
        <div key={i} className="contents">
          <dt className="text-muted-foreground">{f.label}</dt>
          <dd className="truncate font-medium text-foreground" title={f.value}>
            {displayValue(f.value)}
          </dd>
        </div>
      ))}
      {fields.length > MAX_ROWS && (
        <dd className="col-span-2 text-muted-foreground">and {fields.length - MAX_ROWS} more</dd>
      )}
    </dl>
  );
}
