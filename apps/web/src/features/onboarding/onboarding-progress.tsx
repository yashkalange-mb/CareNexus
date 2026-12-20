import type { Step } from '@/components/common/stepper';
import type { OnboardingCase, OnboardingStatus } from '@/types/onboarding';

/**
 * The patient journey, mirroring the server's onboarding state machine. The UI only *reads* the stage from the
 * server status; it never sets it. "Personal information" has three local parts the patient moves between while the
 * case is INFORMATION_PENDING.
 */
export const ONBOARDING_STAGES: Step[] = [
  { key: 'invitation', label: 'Invitation', description: 'Your care organization invited you.' },
  { key: 'account', label: 'Account & email', description: 'Create an account and verify your email.' },
  { key: 'information', label: 'Personal information', description: 'Tell your care team who you are.' },
  { key: 'identity', label: 'Identity review', description: 'Your care team checks your details.' },
  { key: 'consent', label: 'Consent', description: 'Review and decide on consent documents.' },
  { key: 'ready', label: 'Ready for activation', description: 'Your coordinator activates your account.' },
  { key: 'active', label: 'Active', description: 'Your care starts here.' },
];

export type InfoPart = 'about' | 'contact' | 'review';
export const INFO_PARTS: Array<{ key: InfoPart; label: string }> = [
  { key: 'about', label: 'About you' },
  { key: 'contact', label: 'Contact & preferences' },
  { key: 'review', label: 'Review & submit' },
];

const STAGE_BY_STATUS: Partial<Record<OnboardingStatus, number>> = {
  INVITED: 1,
  EMAIL_PENDING: 1,
  EMAIL_VERIFIED: 2,
  INFORMATION_PENDING: 2,
  IDENTITY_REVIEW_PENDING: 3,
  CONSENT_PENDING: 4,
  READY_FOR_ACTIVATION: 5,
  ACTIVE: 6,
};

/** Index into ONBOARDING_STAGES for the case, and whether the journey stopped there (rejected / cancelled). */
export function stageOf(kase: Pick<OnboardingCase, 'status' | 'transitions'>): { index: number; stopped: boolean } {
  if (kase.status === 'REJECTED' || kase.status === 'CANCELLED') {
    const last = [...kase.transitions].reverse().find((t) => t.to === kase.status);
    const from = last?.from ? STAGE_BY_STATUS[last.from] : undefined;
    return { index: from ?? (kase.status === 'REJECTED' ? 3 : 2), stopped: true };
  }
  return { index: STAGE_BY_STATUS[kase.status] ?? 2, stopped: false };
}

/** Who acts next, in plain language, for the "What happens next" panel. */
export function nextActor(status: OnboardingStatus): { who: 'you' | 'team' | 'none'; text: string } {
  switch (status) {
    case 'INVITED':
    case 'EMAIL_PENDING':
      return { who: 'you', text: 'Verify your email address with the code we sent you.' };
    case 'EMAIL_VERIFIED':
    case 'INFORMATION_PENDING':
      return {
        who: 'you',
        text: 'Complete your details and submit them. Your progress is saved after each part, so you can come back later.',
      };
    case 'IDENTITY_REVIEW_PENDING':
      return {
        who: 'team',
        text: 'A care coordinator is reviewing your details. You don’t need to do anything right now — we’ll email you.',
      };
    case 'CONSENT_PENDING':
      return { who: 'you', text: 'Read the consent documents and record your decisions. Required documents must be accepted.' };
    case 'READY_FOR_ACTIVATION':
      return { who: 'team', text: 'Your care coordinator will activate your account. You don’t need to do anything.' };
    case 'ACTIVE':
      return { who: 'none', text: 'Your account is active.' };
    default:
      return { who: 'none', text: 'Please contact your care organization for more information.' };
  }
}
