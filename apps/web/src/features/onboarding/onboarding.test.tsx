import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/api-error';
import { consentService } from '@/services/consent.service';
import { onboardingService } from '@/services/onboarding.service';
import { authValue, makeUser, renderRoute } from '@/tests/render';
import type { OnboardingCase } from '@/types/onboarding';
import { OnboardingQueuePage } from './onboarding-queue-page';
import { PatientOnboardingPage } from './patient-onboarding-page';

vi.mock('@/services/onboarding.service', () => ({
  onboardingService: { mine: vi.fn(), saveDraft: vi.fn(), submit: vi.fn(), queue: vi.fn() },
  invitationService: {},
}));
vi.mock('@/services/consent.service', () => ({ consentService: { documents: vi.fn(), decide: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));

const baseCase: OnboardingCase = {
  id: 'case-1',
  organizationId: 'org-1',
  patientProfileId: 'pp-1',
  status: 'INFORMATION_PENDING',
  patientName: 'Synthetic Patient',
  email: 'synthetic.patient@example.test',
  draft: null,
  correctionsRequestedReason: null,
  closedReason: null,
  submittedAt: null,
  activatedAt: null,
  fhirSync: null,
  transitions: [],
  identityReviews: [],
  consents: [],
};

beforeEach(() => vi.clearAllMocks());

describe('PatientOnboardingPage', () => {
  it('validates personal information before saving', async () => {
    vi.mocked(onboardingService.mine).mockResolvedValue(baseCase);
    renderRoute(<PatientOnboardingPage />, { auth: authValue(makeUser(['PATIENT'])) });
    await userEvent.click(await screen.findByRole('button', { name: 'Save and continue' }));
    expect(await screen.findByText('Enter your given name')).toBeInTheDocument();
    expect(screen.getByText('Enter your date of birth')).toBeInTheDocument();
    expect(onboardingService.saveDraft).not.toHaveBeenCalled();
  });

  it('saves personal information and moves to the contact step', async () => {
    vi.mocked(onboardingService.mine).mockResolvedValue(baseCase);
    vi.mocked(onboardingService.saveDraft).mockImplementation(async (patch) => ({ ...baseCase, draft: patch }));
    renderRoute(<PatientOnboardingPage />, { auth: authValue(makeUser(['PATIENT'])) });
    await userEvent.type(await screen.findByLabelText(/Given name/), 'Synthetic');
    await userEvent.type(screen.getByLabelText(/Family name/), 'Patient');
    await userEvent.type(screen.getByLabelText(/Date of birth/), '1985-04-12');
    await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    await waitFor(() =>
      expect(onboardingService.saveDraft).toHaveBeenCalledWith({
        givenName: 'Synthetic',
        familyName: 'Patient',
        birthDate: '1985-04-12',
      }),
    );
    expect(await screen.findByLabelText(/Mobile phone/)).toBeInTheDocument();
    expect(screen.getByText(/Step 3 of 7/)).toBeInTheDocument();
    expect(screen.getByText(/Part 2 of 3: Contact & preferences/)).toBeInTheDocument();
  });

  it('shows the corrections reason requested by staff', async () => {
    vi.mocked(onboardingService.mine).mockResolvedValue({
      ...baseCase,
      correctionsRequestedReason: 'Please confirm your phone number',
    });
    renderRoute(<PatientOnboardingPage />, { auth: authValue(makeUser(['PATIENT'])) });
    expect(await screen.findByText('Please confirm your phone number')).toBeInTheDocument();
  });

  it('explains that identity review is a staff review', async () => {
    vi.mocked(onboardingService.mine).mockResolvedValue({ ...baseCase, status: 'IDENTITY_REVIEW_PENDING' });
    renderRoute(<PatientOnboardingPage />, { auth: authValue(makeUser(['PATIENT'])) });
    expect(await screen.findByText(/not\s+the same as verifying your identity/)).toBeInTheDocument();
  });

  it('records consent against the presented version', async () => {
    vi.mocked(onboardingService.mine).mockResolvedValue({ ...baseCase, status: 'CONSENT_PENDING' });
    vi.mocked(consentService.documents).mockResolvedValue([
      {
        documentId: 'doc-1',
        type: 'TREATMENT',
        title: 'Consent to treatment',
        requiredForOnboarding: true,
        versionId: 'ver-3',
        version: 3,
        policyVersion: 'POC-2026.1',
        publishedAt: '2026-10-01T00:00:00Z',
        content: 'Synthetic consent text',
        contentHash: 'a'.repeat(64),
      },
    ]);
    vi.mocked(consentService.decide).mockResolvedValue({} as never);
    renderRoute(<PatientOnboardingPage />, { auth: authValue(makeUser(['PATIENT'])) });
    expect(await screen.findByText('Synthetic consent text')).toBeInTheDocument();
    expect(screen.getByText(/Version 3/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'I agree' }));
    await waitFor(() => expect(consentService.decide).toHaveBeenCalledWith('ver-3', 'ACCEPTED'));
  });

  it('shows an error state with retry when loading fails', async () => {
    vi.mocked(onboardingService.mine).mockRejectedValue(
      new ApiError(500, 'INTERNAL_ERROR', 'Internal error', 'corr-9'),
    );
    renderRoute(<PatientOnboardingPage />, { auth: authValue(makeUser(['PATIENT'])) });
    expect(await screen.findByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByText(/corr-9/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument();
  });
});

describe('OnboardingQueuePage', () => {
  const auth = authValue(makeUser(['COORDINATOR']));

  it('renders queue rows from the API', async () => {
    vi.mocked(onboardingService.queue).mockResolvedValue({
      items: [
        {
          id: 'c1',
          patientProfileId: 'p1',
          patientName: 'Synthetic Queue',
          email: 'q@example.test',
          status: 'IDENTITY_REVIEW_PENDING',
          submittedAt: null,
          updatedAt: '2026-10-30T10:00:00Z',
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
    });
    renderRoute(<OnboardingQueuePage />, { auth });
    expect(await screen.findByRole('link', { name: 'Synthetic Queue' })).toHaveAttribute(
      'href',
      '/coordinator/onboarding/c1',
    );
    expect(screen.getByText('Awaiting review', { selector: 'span' })).toBeInTheDocument();
    expect(onboardingService.queue).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org-1', filter: 'AWAITING_REVIEW', page: 1 }),
      expect.anything(),
    );
  });

  it('shows an empty state', async () => {
    vi.mocked(onboardingService.queue).mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0 });
    renderRoute(<OnboardingQueuePage />, { auth });
    expect(await screen.findByText('No onboarding cases here')).toBeInTheDocument();
  });

  it('shows a permission-denied state', async () => {
    vi.mocked(onboardingService.queue).mockRejectedValue(new ApiError(403, 'FORBIDDEN', 'No'));
    renderRoute(<OnboardingQueuePage />, { auth });
    expect(await screen.findByText("You don't have access to this")).toBeInTheDocument();
  });
});
