import { Check, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Mirrors `newPasswordField` in lib/validation.ts (which mirrors the API). The API stays the authority. */
export const PASSWORD_RULES = [
  { key: 'length', label: 'At least 12 characters', test: (v: string) => v.length >= 12 && v.length <= 128 },
  { key: 'letter', label: 'A letter', test: (v: string) => /[A-Za-z]/.test(v) },
  { key: 'digit', label: 'A number', test: (v: string) => /[0-9]/.test(v) },
] as const;

/** Live checklist under a new-password field. Each rule's state is in its text, not only its icon. */
export function PasswordRequirements({ value, id }: { value: string; id?: string }) {
  return (
    <ul id={id} className="grid gap-1 text-xs sm:grid-cols-3" aria-label="Requirements for your password">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(value);
        return (
          <li
            key={rule.key}
            className={cn('flex items-center gap-1.5', met ? 'text-success' : 'text-muted-foreground')}
          >
            {met ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-3" aria-hidden />}
            {rule.label}
            <span className="sr-only">{met ? ' — met' : ' — not yet met'}</span>
          </li>
        );
      })}
    </ul>
  );
}
