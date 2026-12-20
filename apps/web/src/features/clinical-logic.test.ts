import { describe, expect, it } from 'vitest';
import { dueText, groupTasks, isOverdue } from '@/features/care-plans/task-list';
import { treatmentConsentBlock } from '@/features/consent/treatment-consent';
import { activationRequirements } from '@/features/onboarding/onboarding-case-page';
import { nextActor, ONBOARDING_STAGES, stageOf } from '@/features/onboarding/onboarding-progress';
import type { CareTask } from '@/types/care-plans';
import type { ConsentStatus, OnboardingCase } from '@/types/onboarding';

const TODAY = '2027-03-10';
const task = (over: Partial<CareTask>): CareTask => ({
  id: over.id ?? Math.random().toString(36).slice(2),
  carePlanId: 'plan-1',
  description: 'Synthetic task',
  status: 'REQUESTED',
  priority: 'routine',
  dueDate: null,
  owner: 'PATIENT',
  completedAt: null,
  ...over,
});

describe('task due dates and grouping', () => {
  it('treats only open tasks due before today as overdue', () => {
    expect(isOverdue(task({ dueDate: '2027-03-09' }), TODAY)).toBe(true);
    expect(isOverdue(task({ dueDate: '2027-03-10' }), TODAY)).toBe(false);
    expect(isOverdue(task({ dueDate: '2027-03-01', status: 'COMPLETED' }), TODAY)).toBe(false);
    expect(isOverdue(task({ dueDate: null }), TODAY)).toBe(false);
  });

  it('describes due dates in plain language', () => {
    expect(dueText(task({ dueDate: '2027-03-10' }), TODAY)).toBe('Due today');
    expect(dueText(task({ dueDate: '2027-03-11' }), TODAY)).toBe('Due tomorrow');
    expect(dueText(task({ dueDate: '2027-03-01' }), TODAY)).toMatch(/\(overdue\)$/);
    expect(dueText(task({ dueDate: null }), TODAY)).toBeNull();
  });

  it('puts each task in exactly one group, in the order people act on them', () => {
    const tasks = [
      task({ id: 'done', status: 'COMPLETED', dueDate: '2027-03-01' }),
      task({ id: 'later', dueDate: '2027-04-01' }),
      task({ id: 'late', dueDate: '2027-03-01', status: 'IN_PROGRESS' }),
      task({ id: 'today', dueDate: TODAY }),
      task({ id: 'started', status: 'IN_PROGRESS' }),
      task({ id: 'whenever' }),
      task({ id: 'stopped', status: 'CANCELLED' }),
    ];
    const groups = groupTasks(tasks, TODAY);
    expect(groups.map((g) => g.key)).toEqual(['overdue', 'today', 'in-progress', 'upcoming', 'anytime', 'completed', 'cancelled']);
    expect(groups.map((g) => g.tasks.map((t) => t.id))).toEqual([['late'], ['today'], ['started'], ['later'], ['whenever'], ['done'], ['stopped']]);
    expect(groups.flatMap((g) => g.tasks)).toHaveLength(tasks.length);
  });

  it('omits empty groups', () => {
    expect(groupTasks([], TODAY)).toEqual([]);
  });
});

const consent = (over: Partial<ConsentStatus>): ConsentStatus => ({
  documentId: 'doc-1',
  type: 'TREATMENT',
  title: 'Consent to care coordination',
  requiredForOnboarding: true,
  currentVersionId: 'v1',
  currentVersion: 1,
  status: 'ACCEPTED',
  decidedVersion: 1,
  decidedAt: '2027-01-01T00:00:00Z',
  ...over,
});

describe('treatmentConsentBlock (mirror of the server clinical.write rule)', () => {
  it('does not block when Treatment consent is accepted', () => {
    expect(treatmentConsentBlock([consent({})])).toBeNull();
  });
  it.each(['WITHDRAWN', 'DECLINED', 'NOT_DECIDED', 'RECONSENT_REQUIRED'] as const)('blocks when Treatment consent is %s', (status) => {
    expect(treatmentConsentBlock([consent({ status })])?.status).toBe(status);
  });
  it('does not apply when the organization has no published Treatment document', () => {
    expect(treatmentConsentBlock([consent({ status: 'WITHDRAWN', currentVersionId: null })])).toBeNull();
    expect(treatmentConsentBlock([consent({ type: 'PRIVACY_NOTICE', status: 'WITHDRAWN' })])).toBeNull();
    expect(treatmentConsentBlock(undefined)).toBeNull();
  });
});

const kase = (over: Partial<OnboardingCase>): OnboardingCase => ({
  id: 'case-1',
  organizationId: 'org-1',
  patientProfileId: 'p-1',
  status: 'CONSENT_PENDING',
  patientName: 'Synthetic Patient',
  email: 'synthetic@example.test',
  draft: null,
  correctionsRequestedReason: null,
  closedReason: null,
  submittedAt: '2027-01-02T00:00:00Z',
  activatedAt: null,
  fhirSync: null,
  transitions: [
    { from: null, to: 'INVITED', actorKind: 'STAFF', reason: null, at: '2027-01-01T00:00:00Z' },
    { from: 'INVITED', to: 'EMAIL_PENDING', actorKind: 'PATIENT', reason: null, at: '2027-01-01T01:00:00Z' },
    { from: 'EMAIL_PENDING', to: 'EMAIL_VERIFIED', actorKind: 'PATIENT', reason: null, at: '2027-01-01T02:00:00Z' },
  ],
  identityReviews: [{ decision: 'APPROVED', reason: null, at: '2027-01-03T00:00:00Z' }],
  consents: [consent({ status: 'NOT_DECIDED' }), consent({ documentId: 'doc-2', type: 'PRIVACY_NOTICE' })],
  ...over,
});

describe('onboarding journey', () => {
  it('has the seven stages shown to patients', () => {
    expect(ONBOARDING_STAGES).toHaveLength(7);
  });

  it('maps server statuses to stages without changing them', () => {
    expect(stageOf(kase({ status: 'INFORMATION_PENDING' }))).toEqual({ index: 2, stopped: false });
    expect(stageOf(kase({ status: 'CONSENT_PENDING' }))).toEqual({ index: 4, stopped: false });
    expect(stageOf(kase({ status: 'ACTIVE' }))).toEqual({ index: 6, stopped: false });
  });

  it('shows where a rejected or cancelled journey stopped', () => {
    const rejected = kase({
      status: 'REJECTED',
      transitions: [{ from: 'IDENTITY_REVIEW_PENDING', to: 'REJECTED', actorKind: 'STAFF', reason: null, at: '2027-01-04T00:00:00Z' }],
    });
    expect(stageOf(rejected)).toEqual({ index: 3, stopped: true });
  });

  it('says who acts next', () => {
    expect(nextActor('IDENTITY_REVIEW_PENDING').who).toBe('team');
    expect(nextActor('CONSENT_PENDING').who).toBe('you');
    expect(nextActor('ACTIVE').who).toBe('none');
  });

  it('derives activation prerequisites from the case only', () => {
    const reqs = activationRequirements(kase({}));
    expect(reqs.map((r) => [r.label, r.done])).toEqual([
      ['Email verified', true],
      ['Information submitted', true],
      ['Identity review approved', true],
      ['Required consent accepted', false],
    ]);
    expect(reqs[3].detail).toBe('1 of 2 accepted');
  });
});
