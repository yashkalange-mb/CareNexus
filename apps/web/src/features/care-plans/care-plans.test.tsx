import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/api-error';
import { carePlanService } from '@/services/care-plan.service';
import { authValue, makeUser, renderRoute } from '@/tests/render';
import type { CareTask } from '@/types/care-plans';
import { CreateCarePlanDialog } from './care-plan-forms';
import { MyTasksPage } from './patient-plan-pages';

vi.mock('@/services/care-plan.service', () => ({
  carePlanService: { create: vi.fn(), myTasks: vi.fn(), completeTask: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => vi.clearAllMocks());

describe('CreateCarePlanDialog', () => {
  it('validates the title and date order before creating', async () => {
    renderRoute(<CreateCarePlanDialog patientProfileId="p1" onCreated={vi.fn()} />, {
      auth: authValue(makeUser(['CLINICIAN'])),
    });
    await userEvent.click(screen.getByRole('button', { name: /New care plan/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Start date/), '2026-12-01');
    await userEvent.type(within(dialog).getByLabelText(/End date/), '2026-11-01');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create draft' }));
    expect(await within(dialog).findByText('Enter a title')).toBeInTheDocument();
    expect(within(dialog).getByText('End date must be after the start date')).toBeInTheDocument();
    expect(carePlanService.create).not.toHaveBeenCalled();
  });

  it('creates a draft plan', async () => {
    const onCreated = vi.fn();
    vi.mocked(carePlanService.create).mockResolvedValue({ id: 'cp1' } as never);
    renderRoute(<CreateCarePlanDialog patientProfileId="p1" onCreated={onCreated} />, {
      auth: authValue(makeUser(['CLINICIAN'])),
    });
    await userEvent.click(screen.getByRole('button', { name: /New care plan/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Title/), 'Synthetic plan');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create draft' }));
    await waitFor(() =>
      expect(carePlanService.create).toHaveBeenCalledWith({
        patientProfileId: 'p1',
        title: 'Synthetic plan',
        description: undefined,
        periodStart: undefined,
        periodEnd: undefined,
      }),
    );
    expect(onCreated).toHaveBeenCalledWith({ id: 'cp1' });
  });

  it('shows the integration-disabled error from the API', async () => {
    vi.mocked(carePlanService.create).mockRejectedValue(
      new ApiError(
        503,
        'INTEGRATION_DISABLED',
        'Clinical records are unavailable: the FHIR integration is disabled in this environment',
      ),
    );
    renderRoute(<CreateCarePlanDialog patientProfileId="p1" onCreated={vi.fn()} />, {
      auth: authValue(makeUser(['CLINICIAN'])),
    });
    await userEvent.click(screen.getByRole('button', { name: /New care plan/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Title/), 'Synthetic plan');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create draft' }));
    expect(await within(dialog).findByText(/FHIR integration is disabled/)).toBeInTheDocument();
  });
});

describe('MyTasksPage', () => {
  const task = (over: Partial<CareTask>): CareTask => ({
    id: 't1',
    carePlanId: 'cp1',
    planTitle: 'Activity plan',
    description: 'Record a walk',
    status: 'REQUESTED',
    priority: 'routine',
    dueDate: '2099-01-01',
    owner: 'PATIENT',
    completedAt: null,
    ...over,
  });

  it('lets patients complete only their own open tasks', async () => {
    vi.mocked(carePlanService.myTasks).mockResolvedValue([
      task({}),
      task({ id: 't2', description: 'Clinician review', owner: 'CARE_TEAM' }),
    ]);
    vi.mocked(carePlanService.completeTask).mockResolvedValue(task({ status: 'COMPLETED' }));
    renderRoute(<MyTasksPage />, { auth: authValue(makeUser(['PATIENT'])) });
    expect(await screen.findByText('Record a walk')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Mark .* as done/ })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Mark "Record a walk" as done' }));
    await waitFor(() => expect(carePlanService.completeTask).toHaveBeenCalledWith('t1'));
    expect(await screen.findByText('Completed')).toBeInTheDocument();
  });

  it('marks overdue tasks', async () => {
    vi.mocked(carePlanService.myTasks).mockResolvedValue([task({ dueDate: '2020-01-01' })]);
    renderRoute(<MyTasksPage />, { auth: authValue(makeUser(['PATIENT'])) });
    expect(await screen.findByText(/\(overdue\)/)).toBeInTheDocument();
  });

  it('shows an empty state', async () => {
    vi.mocked(carePlanService.myTasks).mockResolvedValue([]);
    renderRoute(<MyTasksPage />, { auth: authValue(makeUser(['PATIENT'])) });
    expect(await screen.findByText('No tasks')).toBeInTheDocument();
  });
});
