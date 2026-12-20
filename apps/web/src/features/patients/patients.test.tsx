import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CareTeamPanel } from '@/features/care-team/care-team-panel';
import { ApiError } from '@/services/api-error';
import { careTeamService, patientService } from '@/services/patient.service';
import { authValue, makeUser, renderRoute } from '@/tests/render';
import { PatientDirectoryPage } from './patient-directory-page';

vi.mock('@/services/patient.service', () => ({
  patientService: { directory: vi.fn() },
  careTeamService: { list: vi.fn(), staff: vi.fn(), assign: vi.fn(), end: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

beforeEach(() => vi.clearAllMocks());

describe('PatientDirectoryPage', () => {
  it('requests server-side pages and renders rows', async () => {
    vi.mocked(patientService.directory).mockResolvedValue({
      items: [
        {
          id: 'p1',
          displayName: 'Synthetic Anna',
          email: 'a@example.test',
          status: 'ACTIVE',
          onboardingStatus: 'ACTIVE',
          updatedAt: '2026-10-30T00:00:00Z',
          careTeam: [{ fullName: 'Dr Synthetic', responsibility: 'PRIMARY_CLINICIAN' }],
        },
      ],
      page: 1,
      pageSize: 20,
      total: 41,
    });
    renderRoute(<PatientDirectoryPage basePath="/coordinator/patients" />, {
      auth: authValue(makeUser(['COORDINATOR'])),
    });
    expect(await screen.findByRole('link', { name: 'Synthetic Anna' })).toHaveAttribute(
      'href',
      '/coordinator/patients/p1',
    );
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Showing 1–20 of 41')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Next/ }));
    await waitFor(() =>
      expect(patientService.directory).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2, pageSize: 20 }),
        expect.anything(),
      ),
    );
  });

  it('explains clinician scoping when empty', async () => {
    vi.mocked(patientService.directory).mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0 });
    renderRoute(<PatientDirectoryPage basePath="/clinician/patients" />, { auth: authValue(makeUser(['CLINICIAN'])) });
    expect(await screen.findByText('Only patients assigned to you appear here.')).toBeInTheDocument();
  });

  it('shows permission denied', async () => {
    vi.mocked(patientService.directory).mockRejectedValue(new ApiError(403, 'FORBIDDEN', 'no'));
    renderRoute(<PatientDirectoryPage basePath="/x" />, { auth: authValue(makeUser(['COORDINATOR'])) });
    expect(await screen.findByText("You don't have access to this")).toBeInTheDocument();
  });
});

describe('CareTeamPanel', () => {
  const member = {
    assignmentId: 'a1',
    userId: 'u1',
    fullName: 'Dr Synthetic',
    memberRole: 'CLINICIAN' as const,
    responsibility: 'PRIMARY_CLINICIAN' as const,
    startedAt: '2026-10-01T00:00:00Z',
    endedAt: null,
    assignmentReason: 'Primary care',
    endReason: null,
  };

  it('hides management actions from users who cannot manage', async () => {
    vi.mocked(careTeamService.list).mockResolvedValue({ active: [member], history: [] });
    renderRoute(<CareTeamPanel patientId="p1" organizationId="org-1" canManage={false} />, {
      auth: authValue(makeUser(['CLINICIAN'])),
    });
    expect(await screen.findByText('Dr Synthetic')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Assign/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'End' })).not.toBeInTheDocument();
  });

  it('requires a reason to end an assignment', async () => {
    vi.mocked(careTeamService.list).mockResolvedValue({ active: [member], history: [] });
    vi.mocked(careTeamService.end).mockResolvedValue();
    renderRoute(<CareTeamPanel patientId="p1" organizationId="org-1" canManage />, {
      auth: authValue(makeUser(['COORDINATOR'])),
    });
    await userEvent.click(await screen.findByRole('button', { name: 'End' }));
    const confirm = await screen.findByRole('button', { name: 'End assignment' });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Reason/), 'Moved to another clinic');
    await userEvent.click(confirm);
    await waitFor(() => expect(careTeamService.end).toHaveBeenCalledWith('p1', 'a1', 'Moved to another clinic'));
  });
});
