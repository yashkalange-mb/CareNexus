import { CARE_PLAN_FHIR, canTransitionGoal, canTransitionPlan, canTransitionTask, TASK_FHIR } from './care-plan-status';

describe('care plan, goal and task transitions', () => {
  it.each([
    ['DRAFT', 'ACTIVE', true],
    ['ACTIVE', 'ON_HOLD', true],
    ['ON_HOLD', 'ACTIVE', true],
    ['ACTIVE', 'COMPLETED', true],
    ['ACTIVE', 'REVOKED', true],
    ['ON_HOLD', 'REVOKED', true],
    ['DRAFT', 'REVOKED', true],
    ['DRAFT', 'COMPLETED', false],
    ['ON_HOLD', 'COMPLETED', false],
    ['COMPLETED', 'ACTIVE', false],
    ['REVOKED', 'ACTIVE', false],
  ] as const)('plan %s → %s: %s', (from, to, ok) => expect(canTransitionPlan(from, to)).toBe(ok));

  it.each([
    ['REQUESTED', 'IN_PROGRESS', true],
    ['REQUESTED', 'COMPLETED', true],
    ['IN_PROGRESS', 'COMPLETED', true],
    ['IN_PROGRESS', 'CANCELLED', true],
    ['COMPLETED', 'IN_PROGRESS', false],
    ['CANCELLED', 'REQUESTED', false],
  ] as const)('task %s → %s: %s', (from, to, ok) => expect(canTransitionTask(from, to)).toBe(ok));

  it('goals cannot be reopened once completed or cancelled', () => {
    expect(canTransitionGoal('COMPLETED', 'ACTIVE')).toBe(false);
    expect(canTransitionGoal('CANCELLED', 'ACTIVE')).toBe(false);
    expect(canTransitionGoal('ON_HOLD', 'ACTIVE')).toBe(true);
  });

  it('maps to valid FHIR R4 codes', () => {
    expect(Object.values(CARE_PLAN_FHIR)).toEqual(['draft', 'active', 'on-hold', 'completed', 'revoked']);
    expect(Object.values(TASK_FHIR)).toEqual(['requested', 'in-progress', 'completed', 'cancelled']);
  });
});
