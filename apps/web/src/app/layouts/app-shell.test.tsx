import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { authValue, makeUser, renderRoute } from '@/tests/render';
import { AppShell } from './app-shell';

vi.mock('@/services/health.service', () => ({
  healthService: {
    readiness: vi.fn().mockResolvedValue({ status: 'ready', checks: { database: 'up', fhir: 'disabled' } }),
  },
}));

describe('AppShell', () => {
  it('shows role-specific navigation', () => {
    renderRoute(
      <AppShell>
        <p>content</p>
      </AppShell>,
      { auth: authValue(makeUser(['PATIENT'])) },
    );
    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0];
    expect(within(nav).getByText('My care plans')).toBeInTheDocument();
    expect(within(nav).queryByText('Audit events')).not.toBeInTheDocument();
  });

  it('shows administrator navigation without clinical sections', () => {
    renderRoute(
      <AppShell>
        <p>content</p>
      </AppShell>,
      { auth: authValue(makeUser(['ADMIN'])) },
    );
    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0];
    expect(within(nav).getByText('Audit events')).toBeInTheDocument();
    expect(within(nav).queryByText('Care plans')).not.toBeInTheDocument();
  });

  it('announces integration-disabled mode', async () => {
    renderRoute(
      <AppShell>
        <p>content</p>
      </AppShell>,
      { auth: authValue(makeUser(['CLINICIAN'])) },
    );
    expect(await screen.findByText(/Integration-disabled mode/)).toBeInTheDocument();
  });
});
