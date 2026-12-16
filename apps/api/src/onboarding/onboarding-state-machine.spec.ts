import { canTransition, ONBOARDING_STATUSES, OnboardingStatus, TERMINAL } from './onboarding-state-machine';

describe('onboarding state machine', () => {
  const happyPath: Array<[OnboardingStatus, OnboardingStatus, 'PATIENT' | 'STAFF' | 'SYSTEM']> = [
    ['INVITED', 'EMAIL_PENDING', 'PATIENT'],
    ['EMAIL_PENDING', 'EMAIL_VERIFIED', 'SYSTEM'],
    ['EMAIL_VERIFIED', 'INFORMATION_PENDING', 'SYSTEM'],
    ['INFORMATION_PENDING', 'IDENTITY_REVIEW_PENDING', 'PATIENT'],
    ['IDENTITY_REVIEW_PENDING', 'CONSENT_PENDING', 'STAFF'],
    ['CONSENT_PENDING', 'READY_FOR_ACTIVATION', 'SYSTEM'],
    ['READY_FOR_ACTIVATION', 'ACTIVE', 'STAFF'],
  ];

  it.each(happyPath)('allows %s → %s by %s', (from, to, by) => expect(canTransition(from, to, by)).toBe(true));

  it('allows staff to request corrections and to reject during review', () => {
    expect(canTransition('IDENTITY_REVIEW_PENDING', 'INFORMATION_PENDING', 'STAFF')).toBe(true);
    expect(canTransition('IDENTITY_REVIEW_PENDING', 'REJECTED', 'STAFF')).toBe(true);
  });

  it('does not let patients review, activate or skip steps', () => {
    expect(canTransition('IDENTITY_REVIEW_PENDING', 'CONSENT_PENDING', 'PATIENT')).toBe(false);
    expect(canTransition('READY_FOR_ACTIVATION', 'ACTIVE', 'PATIENT')).toBe(false);
    expect(canTransition('INFORMATION_PENDING', 'ACTIVE', 'PATIENT')).toBe(false);
    expect(canTransition('INVITED', 'INFORMATION_PENDING', 'PATIENT')).toBe(false);
  });

  it('does not let staff bypass review or consent', () => {
    expect(canTransition('IDENTITY_REVIEW_PENDING', 'ACTIVE', 'STAFF')).toBe(false);
    expect(canTransition('CONSENT_PENDING', 'ACTIVE', 'STAFF')).toBe(false);
    expect(canTransition('CONSENT_PENDING', 'READY_FOR_ACTIVATION', 'STAFF')).toBe(false);
    expect(canTransition('INFORMATION_PENDING', 'CONSENT_PENDING', 'STAFF')).toBe(false);
  });

  it('allows cancellation by staff from every non-terminal state only', () => {
    for (const s of ONBOARDING_STATUSES) {
      expect(canTransition(s, 'CANCELLED', 'STAFF')).toBe(!TERMINAL.has(s));
      expect(canTransition(s, 'CANCELLED', 'PATIENT')).toBe(false);
    }
  });

  it('has no transitions out of terminal states', () => {
    for (const from of TERMINAL) {
      for (const to of ONBOARDING_STATUSES) {
        for (const by of ['PATIENT', 'STAFF', 'SYSTEM'] as const) expect(canTransition(from, to, by)).toBe(false);
      }
    }
  });
});
