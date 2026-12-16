import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { consentService } from '@/services/consent.service';
import { authValue, makeUser, renderRoute } from '@/tests/render';
import { ConsentPrivacyPage } from './consent-privacy-page';

vi.mock('@/services/consent.service', () => ({
  consentService: { mine: vi.fn(), documents: vi.fn(), decide: vi.fn(), withdraw: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const doc = {
  documentId: 'd1',
  type: 'TREATMENT',
  title: 'Consent to care coordination',
  requiredForOnboarding: true,
  versionId: 'v2',
  version: 2,
  policyVersion: 'POC-2026.2',
  publishedAt: '2026-10-01T00:00:00Z',
  content: 'Synthetic consent text',
  contentHash: 'b'.repeat(64),
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(consentService.documents).mockResolvedValue([doc]);
});

describe('ConsentPrivacyPage', () => {
  it('asks for re-consent after a material change', async () => {
    vi.mocked(consentService.mine).mockResolvedValue({
      organizationId: 'org-1',
      documents: [
        {
          documentId: 'd1',
          type: 'TREATMENT',
          title: 'Consent to care coordination',
          requiredForOnboarding: true,
          currentVersionId: 'v2',
          currentVersion: 2,
          status: 'RECONSENT_REQUIRED',
          decidedVersion: 1,
          decidedAt: '2026-09-01T00:00:00Z',
        },
      ],
      history: [],
    });
    renderRoute(<ConsentPrivacyPage />, { auth: authValue(makeUser(['PATIENT'])) });
    expect(await screen.findByText('Updated documents need your review')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'I agree' }));
    await waitFor(() => expect(consentService.decide).toHaveBeenCalledWith('v2', 'ACCEPTED'));
  });

  it('withdraws an accepted consent and shows history', async () => {
    vi.mocked(consentService.mine).mockResolvedValue({
      organizationId: 'org-1',
      documents: [
        {
          documentId: 'd1',
          type: 'TREATMENT',
          title: 'Consent to care coordination',
          requiredForOnboarding: true,
          currentVersionId: 'v2',
          currentVersion: 2,
          status: 'ACCEPTED',
          decidedVersion: 2,
          decidedAt: '2026-10-02T00:00:00Z',
        },
      ],
      history: [
        {
          id: 'h1',
          documentId: 'd1',
          documentTitle: 'Consent to care coordination',
          version: 2,
          decision: 'ACCEPTED',
          decidedAt: '2026-10-02T00:00:00Z',
          captureMethod: 'PORTAL_SELF_SERVICE',
          policyVersion: 'POC-2026.2',
          actorIsPatient: true,
          withdrawalReason: null,
        },
      ],
    });
    vi.mocked(consentService.withdraw).mockResolvedValue({} as never);
    renderRoute(<ConsentPrivacyPage />, { auth: authValue(makeUser(['PATIENT'])) });
    expect(await screen.findByText('By patient, online')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Withdraw consent' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/not deleted/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(consentService.withdraw).toHaveBeenCalledWith('d1', undefined));
  });
});
