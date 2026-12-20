import { forwardRef, useState, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';

interface CodeInputProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type' | 'maxLength'> {
  value: string;
  onChange: (value: string) => void;
  length?: number;
}

/**
 * One-time-code entry rendered as separate slots over a single real input, so typing, paste, autofill
 * (`autocomplete="one-time-code"`), screen readers and the label all work as for a normal text field.
 * Non-digits are dropped; nothing is stored outside the form.
 */
export const CodeInput = forwardRef<HTMLInputElement, CodeInputProps>(function CodeInput(
  { value, onChange, length = 6, className, onFocus, onBlur, ...props },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const chars = value.split('');
  const active = Math.min(value.length, length - 1);
  return (
    <div className={cn('relative w-full max-w-sm', className)}>
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        value={value}
        // No native maxLength: it would cut a pasted "123 456" to "123 45" before the spaces are removed.
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, length))}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        className="peer absolute inset-0 z-10 h-full w-full cursor-text bg-transparent font-mono text-transparent caret-transparent opacity-[0.01] outline-none selection:bg-transparent"
        {...props}
      />
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }} aria-hidden>
        {Array.from({ length }, (_, i) => (
          <span
            key={i}
            className={cn(
              'flex h-12 items-center justify-center rounded-lg border border-input bg-card font-mono text-xl font-semibold tabular shadow-xs transition-[border-color,box-shadow]',
              'peer-aria-invalid:border-destructive',
              focused && i === active && 'border-ring ring-[3px] ring-ring/25',
            )}
          >
            {chars[i] ?? (focused && i === active ? <span className="h-5 w-px animate-pulse bg-foreground" /> : '')}
          </span>
        ))}
      </div>
    </div>
  );
});
