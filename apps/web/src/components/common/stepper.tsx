import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface Step {
  key: string;
  label: string;
  description?: string;
}

export type StepState = 'complete' | 'current' | 'upcoming' | 'blocked';

/**
 * Progress through a fixed sequence. Horizontal from `md`. On small screens it collapses to a segmented bar and the
 * next step, with the full vertical list one tap away, so the step's own content stays above the fold.
 * Each step's state is announced in text, so progress is not conveyed by colour or icon alone.
 */
export function Stepper({
  steps,
  currentIndex,
  blocked = false,
  label,
  className,
}: {
  steps: Step[];
  currentIndex: number;
  /** The current step ended the journey (rejected / cancelled). */
  blocked?: boolean;
  label: string;
  className?: string;
}) {
  const stateOf = (i: number): StepState =>
    i < currentIndex ? 'complete' : i === currentIndex ? (blocked ? 'blocked' : 'current') : 'upcoming';
  const STATE_TEXT: Record<StepState, string> = {
    complete: 'completed',
    current: 'current step',
    upcoming: 'not started',
    blocked: 'stopped here',
  };
  const next = !blocked ? steps[currentIndex + 1] : undefined;
  const list = (
    <ol className="grid gap-0 md:flex md:gap-2">
      {steps.map((step, i) => {
        const state = stateOf(i);
        return (
          <li
            key={step.key}
            aria-current={state === 'current' ? 'step' : undefined}
            className="relative flex gap-3 pb-4 last:pb-0 md:flex-1 md:flex-col md:gap-2 md:pb-0"
          >
            {i < steps.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  'absolute top-7 bottom-0 left-[13px] w-px md:top-[13px] md:right-[-0.5rem] md:bottom-auto md:left-9 md:h-px md:w-auto',
                  i < currentIndex ? 'bg-primary' : 'bg-border',
                )}
              />
            )}
            <span
              aria-hidden
              className={cn(
                'relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular ring-1 transition-colors',
                state === 'complete' && 'bg-primary text-primary-foreground ring-primary',
                state === 'current' && 'bg-card text-primary ring-2 ring-primary',
                state === 'upcoming' && 'bg-card text-subtle-foreground ring-border-strong',
                state === 'blocked' && 'bg-destructive-soft text-destructive ring-destructive',
              )}
            >
              {state === 'complete' ? (
                <Check className="size-3.5" />
              ) : state === 'blocked' ? (
                <X className="size-3.5" />
              ) : (
                i + 1
              )}
            </span>
            <span className="min-w-0 pt-0.5 md:pt-0 md:pr-2">
              <span
                className={cn(
                  'block text-sm leading-tight',
                  state === 'upcoming' ? 'text-muted-foreground' : 'font-medium text-foreground',
                )}
              >
                {step.label}
              </span>
              {step.description && (
                <span className="mt-0.5 block text-xs text-muted-foreground md:hidden lg:block">
                  {step.description}
                </span>
              )}
              <span className="sr-only">, {STATE_TEXT[state]}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
  return (
    <nav aria-label={label} className={className}>
      <div className="md:hidden">
        <div className="flex gap-1" aria-hidden>
          {steps.map((step, i) => (
            <span
              key={step.key}
              className={cn(
                'h-1.5 flex-1 rounded-full',
                i < currentIndex && 'bg-primary',
                i === currentIndex && (blocked ? 'bg-destructive' : 'bg-primary/45'),
                i > currentIndex && 'bg-border',
              )}
            />
          ))}
        </div>
        {next && (
          <p className="mt-2 text-xs text-muted-foreground">
            Next: <span className="font-medium text-foreground">{next.label}</span>
          </p>
        )}
        <details className="group mt-2">
          <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1 text-sm font-medium text-primary [&::-webkit-details-marker]:hidden">
            All steps
            <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3">{list}</div>
        </details>
      </div>
      <div className="hidden md:block">{list}</div>
    </nav>
  );
}
