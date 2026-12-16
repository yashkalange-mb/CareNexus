export const ONBOARDING_STATUSES = [
  'INVITED',
  'EMAIL_PENDING',
  'EMAIL_VERIFIED',
  'INFORMATION_PENDING',
  'IDENTITY_REVIEW_PENDING',
  'CONSENT_PENDING',
  'READY_FOR_ACTIVATION',
  'ACTIVE',
  'REJECTED',
  'CANCELLED',
] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];
export type ActorKind = 'PATIENT' | 'STAFF' | 'SYSTEM';

export const TERMINAL: ReadonlySet<OnboardingStatus> = new Set(['ACTIVE', 'REJECTED', 'CANCELLED']);

/**
 * Every permitted transition and who may cause it. Anything not listed is rejected. Cancellation by staff is allowed
 * from every non-terminal state and is added below.
 */
const TRANSITIONS: Array<[OnboardingStatus, OnboardingStatus, ActorKind]> = [
  ['INVITED', 'EMAIL_PENDING', 'PATIENT'], // invitation accepted
  ['EMAIL_PENDING', 'EMAIL_VERIFIED', 'SYSTEM'], // email verified
  ['EMAIL_VERIFIED', 'INFORMATION_PENDING', 'SYSTEM'],
  ['INFORMATION_PENDING', 'IDENTITY_REVIEW_PENDING', 'PATIENT'], // information submitted
  ['IDENTITY_REVIEW_PENDING', 'CONSENT_PENDING', 'STAFF'], // review approved
  ['IDENTITY_REVIEW_PENDING', 'INFORMATION_PENDING', 'STAFF'], // corrections requested
  ['IDENTITY_REVIEW_PENDING', 'REJECTED', 'STAFF'],
  ['CONSENT_PENDING', 'READY_FOR_ACTIVATION', 'SYSTEM'], // all required consents accepted
  ['READY_FOR_ACTIVATION', 'CONSENT_PENDING', 'SYSTEM'], // re-consent needed (new version / decline)
  ['READY_FOR_ACTIVATION', 'ACTIVE', 'STAFF'],
];

const ALLOWED = new Map<string, ActorKind>(TRANSITIONS.map(([from, to, by]) => [`${from}>${to}`, by]));
for (const s of ONBOARDING_STATUSES) if (!TERMINAL.has(s)) ALLOWED.set(`${s}>CANCELLED`, 'STAFF');

export function canTransition(from: OnboardingStatus, to: OnboardingStatus, by: ActorKind): boolean {
  return ALLOWED.get(`${from}>${to}`) === by;
}

/** Queue filters used by coordinators. */
export const QUEUE_FILTERS = {
  AWAITING_PATIENT: ['INVITED', 'EMAIL_PENDING', 'EMAIL_VERIFIED', 'INFORMATION_PENDING'],
  AWAITING_REVIEW: ['IDENTITY_REVIEW_PENDING'],
  CONSENT_PENDING: ['CONSENT_PENDING'],
  READY_FOR_ACTIVATION: ['READY_FOR_ACTIVATION'],
  ACTIVE: ['ACTIVE'],
  CLOSED: ['REJECTED', 'CANCELLED'],
} as const satisfies Record<string, readonly OnboardingStatus[]>;
export type QueueFilter = keyof typeof QUEUE_FILTERS;
