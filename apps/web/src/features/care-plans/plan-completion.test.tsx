import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { carePlanService } from '@/services/care-plan.service';
import { consentService } from '@/services/consent.service';
import { authValue, makeUser, renderRoute } from '@/tests/render';
import type { CarePlanDetail, CareTask } from '@/types/care-plans';
import { CarePlanDetailPage } from './care-plan-detail-page';

vi.mock('@/services/care-plan.service', () => ({ carePlanService: { get: vi.fn(), lifecycle: vi.fn() } }));
vi.mock('@/services/consent.service', () => ({ consentService: { forPatient: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const task = (over: Partial<CareTask>): CareTask => ({
  id: 't1',
  carePlanId: 'cp1',
  description: 'Review blood pressure log',
  status: 'REQUESTED',
  priority: 'routine',
  dueDate: null,
  owner: 'CARE_TEAM',
  completedAt: null,
  ...over,
});

const plan = (tasks: CareTask[]): CarePlanDetail => ({
  id: 'cp1',
  patientProfileId: 'p1',
  patientName: 'Jordan Larsen',
  title: 'Blood pressure control',
  status: 'ACTIVE',
  periodStart: null,
  periodEnd: null,
  updatedAt: '2026-12-20T10:00:00Z',
  progress: { completed: tasks.filter((t) => t.status === 'COMPLETED').length, total: tasks.length },
  description: null,
  authorName: 'Dr Synthetic Ada',
  fhirId: 'fhir-cp1',
  goals: [],
  tasks,
  canEdit: true,
});

const open = (tasks: CareTask[]) => {
  vi.mocked(carePlanService.get).mockResolvedValue(plan(tasks));
  renderRoute(<CarePlanDetailPage />, { path: '/clinician/care-plans/:id', auth: authValue(makeUser(['CLINICIAN'])) });
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(consentService.forPatient).mockResolvedValue({ documents: [], history: [] });
});

describe('completing a care plan', () => {
  it('is disabled while a task is open, and says why', async () => {
    open([task({}), task({ id: 't2', description: 'Order labs', status: 'CANCELLED' })]);
    const button = await screen.findByRole('button', { name: /Mark complete/ });
    expect(button).toBeDisabled();
    await userEvent.hover(button.parentElement!);
    expect((await screen.findAllByText('Complete or cancel the 1 open task first')).length).toBeGreaterThan(0);
  });

  it('is available once every task is done or cancelled', async () => {
    open([task({ status: 'COMPLETED' }), task({ id: 't2', status: 'CANCELLED' })]);
    expect(await screen.findByRole('button', { name: /Mark complete/ })).toBeEnabled();
  });
});
