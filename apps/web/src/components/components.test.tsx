import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { NAVIGATION, shortLabel } from '@/app/config/navigation';
import { ThemeProvider } from '@/app/providers/theme-provider';
import { useTheme } from '@/app/providers/theme-context';
import { Stepper } from '@/components/common/stepper';
import { DataTable } from '@/components/data/data-table';
import { ErrorState } from '@/components/feedback/page-states';
import { CodeInput } from '@/components/forms/code-input';
import { PasswordInput } from '@/components/forms/password-input';
import { CommandPalette, filterCommands, groupCommands, type Command } from '@/components/navigation/command-palette';
import { ApiError } from '@/services/api-error';
import { authValue, makeUser, renderRoute } from '@/tests/render';
import type { Role } from '@/types/auth';
import { Home } from 'lucide-react';
import { MemoryRouter } from 'react-router';

describe('PasswordInput', () => {
  it('toggles visibility with an accessible, stateful button', async () => {
    render(<PasswordInput aria-label="Password" defaultValue="Synthetic-pass-1" />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('CodeInput', () => {
  function Harness() {
    const [v, setV] = useState('');
    return <CodeInput aria-label="Verification code" value={v} onChange={setV} />;
  }
  it('keeps digits only, caps the length and accepts pasted codes', async () => {
    render(<Harness />);
    const input = screen.getByLabelText('Verification code');
    expect(input).toHaveAttribute('autocomplete', 'one-time-code');
    await userEvent.click(input);
    await userEvent.paste('12-34 5678');
    expect(input).toHaveValue('123456');
  });
});

describe('Stepper', () => {
  it('announces each step state in text, not only colour', () => {
    render(
      <Stepper
        label="Progress"
        currentIndex={1}
        steps={[
          { key: 'a', label: 'First' },
          { key: 'b', label: 'Second' },
          { key: 'c', label: 'Third' },
        ]}
      />,
    );
    const nav = screen.getByRole('navigation', { name: 'Progress' });
    expect(within(nav).getAllByText(', completed').length).toBeGreaterThan(0);
    expect(within(nav).getAllByText(', current step').length).toBeGreaterThan(0);
    expect(within(nav).getByText('Next:')).toBeInTheDocument();
  });
});

describe('DataTable', () => {
  it('keeps row details collapsed until the row is expanded', async () => {
    render(
      <DataTable
        columns={[{ header: 'Name', cell: (r: { id: string }) => r.id }]}
        rows={[{ id: 'row-a' }, { id: 'row-b' }]}
        rowKey={(r) => r.id}
        loading={false}
        emptyTitle="Nothing"
        expanded={(r) => <p>details for {r.id}</p>}
        expandLabel={(r) => r.id}
      />,
    );
    expect(screen.queryByText('details for row-a')).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Show details: row-a' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(screen.getByText('details for row-a')).toBeInTheDocument();
    expect(screen.queryByText('details for row-b')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide details: row-a' })).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('ErrorState', () => {
  it('explains a permission denial and offers a way back, without the server message', () => {
    render(
      <MemoryRouter>
        <ErrorState error={new ApiError(403, 'FORBIDDEN', 'internal reason')} back={{ to: '/clinician/patients', label: 'Back to patients' }} />
      </MemoryRouter>,
    );
    expect(screen.getByText("You don't have access to this")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to patients/ })).toHaveAttribute('href', '/clinician/patients');
    expect(screen.queryByText('internal reason')).not.toBeInTheDocument();
  });

  it('marks a clinical service outage as unavailable rather than empty', () => {
    render(
      <MemoryRouter>
        <ErrorState error={new ApiError(503, 'INTEGRATION_UNAVAILABLE', 'x')} onRetry={() => undefined} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument();
  });
});

describe('ThemeProvider', () => {
  function Probe() {
    const { preference, resolved, setPreference } = useTheme();
    return (
      <button type="button" onClick={() => setPreference('dark')}>
        {preference}/{resolved}
      </button>
    );
  }
  it('applies the theme class and persists only the preference', async () => {
    localStorage.clear();
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'system/light' }));
    expect(screen.getByRole('button', { name: 'dark/dark' })).toBeInTheDocument();
    expect(document.documentElement).toHaveClass('dark');
    expect(Object.keys(localStorage)).toEqual(['carenexus.theme']);
    expect(localStorage.getItem('carenexus.theme')).toBe('dark');
  });
});

describe('navigation', () => {
  it('never lists another portal in a role navigation', () => {
    const prefix: Record<Role, string> = { PATIENT: '/patient', CLINICIAN: '/clinician', COORDINATOR: '/coordinator', ADMIN: '/admin' };
    for (const role of Object.keys(prefix) as Role[]) {
      for (const item of NAVIGATION[role]) expect(item.to.startsWith(prefix[role]), `${role} → ${item.to}`).toBe(true);
    }
  });

  it('shortens bottom-bar labels without breaking capitalisation', () => {
    expect(shortLabel('My tasks')).toBe('Tasks');
    expect(shortLabel('Consent & privacy')).toBe('Consent & privacy');
  });

  const cmd = (id: string, label: string, group: string): Command => ({ id, label, group, icon: Home, run: () => undefined });

  it('ranks commands and keeps each group in one block numbered in display order', () => {
    const ranked = filterCommands(
      [cmd('a', 'Consent documents', 'Go to'), cmd('b', 'Match system theme', 'Appearance'), cmd('c', 'Account security', 'Account'), cmd('d', 'Audit events', 'Go to')],
      'con',
    );
    expect(ranked[0].id).toBe('a');
    const groups = groupCommands([cmd('a', 'A', 'Go to'), cmd('b', 'B', 'Account'), cmd('c', 'C', 'Go to')]);
    expect(groups.map((g) => g.group)).toEqual(['Go to', 'Account']);
    expect(groups.flatMap((g) => g.items.map(([c, i]) => `${c.id}${i}`))).toEqual(['a0', 'c1', 'b2']);
  });

  it('offers a patient only patient destinations in the command palette', async () => {
    renderRoute(<CommandPalette open onOpenChange={() => undefined} />, { auth: authValue(makeUser(['PATIENT'])) });
    const list = await screen.findByRole('listbox');
    expect(within(list).getByRole('option', { name: /My tasks/ })).toBeInTheDocument();
    expect(within(list).queryByRole('option', { name: /Users & roles|Audit events|Onboarding queue/ })).not.toBeInTheDocument();
  });
});
