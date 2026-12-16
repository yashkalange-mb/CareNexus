import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { authValue, makeUser, renderRoute } from '@/tests/render';
import { HomeRedirect, RequireAuth, RequireRole } from './guards';

describe('route guards (navigation only)', () => {
  it('sends anonymous users to login', () => {
    const { router } = renderRoute(
      <RequireAuth>
        <p>secret</p>
      </RequireAuth>,
      { path: '/patient', extraRoutes: [{ path: '/login', element: <p>login page</p> }] },
    );
    expect(screen.getByText('login page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('routes each role to its portal', () => {
    for (const [role, path] of [
      ['PATIENT', '/patient'],
      ['CLINICIAN', '/clinician'],
      ['COORDINATOR', '/coordinator'],
      ['ADMIN', '/admin'],
    ] as const) {
      const { router, unmount } = renderRoute(<HomeRedirect />, { auth: authValue(makeUser([role])) });
      expect(router.state.location.pathname).toBe(path);
      unmount();
    }
  });

  it('routes users without memberships to the no-access page', () => {
    const { router } = renderRoute(<HomeRedirect />, { auth: authValue(makeUser([])) });
    expect(router.state.location.pathname).toBe('/no-access');
  });

  it('keeps a patient out of the admin portal', () => {
    renderRoute(
      <RequireRole role="ADMIN">
        <p>admin area</p>
      </RequireRole>,
      { path: '/admin', auth: authValue(makeUser(['PATIENT'])) },
    );
    expect(screen.queryByText('admin area')).not.toBeInTheDocument();
  });
});
