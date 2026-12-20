import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';

const TONES = [
  'bg-primary-soft text-primary-soft-foreground',
  'bg-indigo-soft text-indigo',
  'bg-info-soft text-info',
  'bg-warning-soft text-warning',
  'bg-success-soft text-success',
];

/** Deterministic tone from the name so the same person keeps the same colour. Purely decorative. */
function toneFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

/** Initials avatar. Decorative: the person's name is always rendered as text next to it. */
export function UserAvatar({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none',
        size === 'xs' && 'size-6 text-[0.625rem]',
        size === 'sm' && 'size-7 text-[0.6875rem]',
        size === 'md' && 'size-8 text-xs',
        size === 'lg' && 'size-10 text-sm',
        size === 'xl' && 'size-14 text-lg',
        toneFor(name),
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
