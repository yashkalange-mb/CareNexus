import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { AuthContext, type AuthContextValue } from '@/app/providers/auth-context';
import { ThemeProvider } from '@/app/providers/theme-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import type { CurrentUser, Role } from '@/types/auth';

export function makeUser(roles: Role[] = ['PATIENT'], overrides: Partial<CurrentUser> = {}): CurrentUser {
  return {
    id: 'user-1',
    email: 'synthetic.user@example.test',
    fullName: 'Synthetic User',
    status: 'ACTIVE',
    emailVerified: true,
    memberships: roles.map((role, i) => ({
      id: `m-${i}`,
      organizationId: 'org-1',
      organizationName: 'Synthetic Health',
      role,
    })),
    ...overrides,
  };
}

export function authValue(user: CurrentUser | null, overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: user ? 'authenticated' : 'anonymous',
    user,
    activeMembership: user?.memberships[0] ?? null,
    setActiveMembership: () => undefined,
    login: async () => user!,
    logout: async () => undefined,
    refresh: async () => undefined,
    sessionExpired: false,
    ...overrides,
  };
}

/**
 * Renders `element` at `path` inside a memory router with a stub auth context and the same theme / tooltip providers as
 * the app. Extra routes capture navigation.
 */
export function renderRoute(
  element: ReactElement,
  {
    path = '/',
    auth = authValue(null),
    extraRoutes = [] as RouteObject[],
    state,
  }: { path?: string; auth?: AuthContextValue; extraRoutes?: RouteObject[]; state?: unknown } = {},
) {
  const router = createMemoryRouter([{ path, element }, ...extraRoutes, { path: '*', element: <p>route:other</p> }], {
    initialEntries: [{ pathname: path, state }],
  });
  const utils = render(
    <ThemeProvider>
      <TooltipProvider>
        <AuthContext.Provider value={auth}>
          <RouterProvider router={router} />
        </AuthContext.Provider>
      </TooltipProvider>
    </ThemeProvider>,
  );
  return { ...utils, router };
}
