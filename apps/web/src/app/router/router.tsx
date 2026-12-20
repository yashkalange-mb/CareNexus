import { Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Outlet } from 'react-router';
import { AppShell } from '@/app/layouts/app-shell';
import { AuthProvider } from '@/app/providers/auth-provider';
import { FullPageLoader } from '@/components/feedback/page-states';
import { HomeRedirect, RedirectIfAuthenticated, RequireAuth } from './guards';
import { lazyNamed } from './lazy';
import { NotFoundPage, RouteErrorPage } from './not-found-page';
import { portalRoutes } from './portal-routes';

// Public pages are split out too, so the form/validation libraries they need are not in the entry chunk.
const AccountSecurityPage = lazyNamed(() => import('@/features/account/account-security-page'), 'AccountSecurityPage');
const NoAccessPage = lazyNamed(() => import('@/features/account/no-access-page'), 'NoAccessPage');
const ForgotPasswordPage = lazyNamed(() => import('@/features/auth/forgot-password-page'), 'ForgotPasswordPage');
const LoginPage = lazyNamed(() => import('@/features/auth/login-page'), 'LoginPage');
const RegisterPage = lazyNamed(() => import('@/features/auth/register-page'), 'RegisterPage');
const ResetPasswordPage = lazyNamed(() => import('@/features/auth/reset-password-page'), 'ResetPasswordPage');
const VerifyEmailPage = lazyNamed(() => import('@/features/auth/verify-email-page'), 'VerifyEmailPage');
const AcceptInvitationPage = lazyNamed(() => import('@/features/invitations/accept-invitation-page'), 'AcceptInvitationPage');

/** Public pages render outside the shell, so they get their own Suspense boundary. */
const publicPage = (node: ReactNode) => <Suspense fallback={<FullPageLoader />}>{node}</Suspense>;

export const routes = [
  {
    errorElement: <RouteErrorPage />,
    element: (
      <AuthProvider>
        <Outlet />
      </AuthProvider>
    ),
    children: [
      {
        path: '/login',
        element: (
          <RedirectIfAuthenticated>
            {publicPage(<LoginPage />)}
          </RedirectIfAuthenticated>
        ),
      },
      {
        path: '/register',
        element: (
          <RedirectIfAuthenticated>
            {publicPage(<RegisterPage />)}
          </RedirectIfAuthenticated>
        ),
      },
      { path: '/verify-email', element: publicPage(<VerifyEmailPage />) },
      { path: '/forgot-password', element: publicPage(<ForgotPasswordPage />) },
      { path: '/reset-password', element: publicPage(<ResetPasswordPage />) },
      { path: '/invitations/accept', element: publicPage(<AcceptInvitationPage />) },
      { path: '/invitations/staff/accept', element: publicPage(<AcceptInvitationPage kind="clinician" />) },
      {
        element: (
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        ),
        children: [
          { path: '/', element: <HomeRedirect /> },
          { path: '/no-access', element: <NoAccessPage /> },
          { path: '/account/security', element: <AccountSecurityPage /> },
          ...portalRoutes,
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
