import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { OnboardingStatus } from '@/types/onboarding';

export const ONBOARDING_STEPS = [
  { key: 'account', label: 'Account' },
  { key: 'email', label: 'Email verification' },
  { key: 'personal', label: 'Personal information' },
  { key: 'contact', label: 'Contact & preferences' },
  { key: 'review', label: 'Review & submit' },
  { key: 'identity', label: 'Identity review' },
  { key: 'consent', label: 'Consent documents' },
  { key: 'activation', label: 'Activation' },
] as const;
export type StepKey = (typeof ONBOARDING_STEPS)[number]['key'];

/** First step that is not yet complete for a given server status. */
export function serverStep(status: OnboardingStatus): StepKey {
  switch (status) {
    case 'INVITED':
    case 'EMAIL_PENDING':
      return 'email';
    case 'EMAIL_VERIFIED':
    case 'INFORMATION_PENDING':
      return 'personal';
    case 'IDENTITY_REVIEW_PENDING':
      return 'identity';
    case 'CONSENT_PENDING':
      return 'consent';
    default:
      return 'activation';
  }
}

export function OnboardingProgress({ current }: { current: StepKey }) {
  const index = ONBOARDING_STEPS.findIndex((s) => s.key === current);
  return (
    <nav aria-label="Onboarding progress">
      <p className="mb-2 text-sm text-muted-foreground">
        Step {index + 1} of {ONBOARDING_STEPS.length}:{' '}
        <span className="font-medium text-foreground">{ONBOARDING_STEPS[index].label}</span>
      </p>
      <ol className="flex gap-1.5">
        {ONBOARDING_STEPS.map((s, i) => (
          <li key={s.key} className="flex-1" aria-current={i === index ? 'step' : undefined}>
            <span
              className={cn(
                'block h-1.5 rounded-full',
                i < index ? 'bg-primary' : i === index ? 'bg-primary/60' : 'bg-muted',
              )}
            />
            <span className="sr-only">
              {s.label}: {i < index ? 'complete' : i === index ? 'current' : 'upcoming'}
            </span>
          </li>
        ))}
      </ol>
      <ol className="mt-3 hidden grid-cols-4 gap-x-4 gap-y-1 text-xs text-muted-foreground md:grid">
        {ONBOARDING_STEPS.map((s, i) => (
          <li key={s.key} className={cn('flex items-center gap-1', i === index && 'font-medium text-foreground')}>
            {i < index ? (
              <Check className="size-3 text-primary" aria-hidden />
            ) : (
              <span className="size-3" aria-hidden />
            )}
            {s.label}
          </li>
        ))}
      </ol>
    </nav>
  );
}
