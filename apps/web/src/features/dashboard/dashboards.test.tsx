import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/api-error';
import { dashboardService } from '@/services/dashboard.service';
import { authValue, makeUser, renderRoute } from '@/tests/render';
import { AdminDashboard, ClinicianDashboard, CoordinatorDashboard } from './staff-dashboards';

vi.mock('@/services/dashboard.service', () => ({
  dashboardService: { clinician: vi.fn(), coordinator: vi.fn(), admin: vi.fn(), activity: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(dashboardService.activity).mockResolvedValue({ items: [], page: 1, pageSize: 10, total: 0 });
});

describe('staff dashboards render real API data', () => {
  it('clinician', async () => {
    vi.mocked(dashboardService.clinician).mockResolvedValue({
      assignedPatients: 7,
      carePlansByStatus: { ACTIVE: 4, DRAFT: 1 },
      openTasks: { patient: 9, careTeam: 3 },
      activePatientsWithoutPlan: 2,
    });
    renderRoute(<ClinicianDashboard />, { auth: authValue(makeUser(['CLINICIAN'])) });
    expect(await screen.findByText('7')).toBeInTheDocument();
    expect(screen.getByText('Assigned patients').closest('a')).toHaveAttribute('href', '/clinician/patients');
    expect(screen.getByText('9 open patient tasks')).toBeInTheDocument();
    expect(await screen.findByText('No recent activity')).toBeInTheDocument();
  });

  it('coordinator', async () => {
    vi.mocked(dashboardService.coordinator).mockResolvedValue({
      onboardingQueue: {
        AWAITING_PATIENT: 5,
        AWAITING_REVIEW: 2,
        CONSENT_PENDING: 1,
        READY_FOR_ACTIVATION: 3,
        ACTIVE: 10,
        CLOSED: 0,
      },
      pendingInvitations: 4,
      failedInvitationDeliveries: 1,
      activePatientsWithoutCareTeam: 6,
    });
    renderRoute(<CoordinatorDashboard />, { auth: authValue(makeUser(['COORDINATOR'])) });
    expect(await screen.findByText('Awaiting identity review')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText('4 open invitations')).toBeInTheDocument();
  });

  it('admin shows a permission-denied state when the API refuses', async () => {
    vi.mocked(dashboardService.admin).mockRejectedValue(new ApiError(403, 'FORBIDDEN', 'no'));
    renderRoute(<AdminDashboard />, { auth: authValue(makeUser(['ADMIN'])) });
    expect(await screen.findByText("You don't have access to this")).toBeInTheDocument();
  });
});
