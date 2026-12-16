import { createBrowserRouter, Outlet } from 'react-router';
import { AppShell } from '@/app/layouts/app-shell';
import { AuthProvider } from '@/app/providers/auth-provider';
import { AccountSecurityPage } from '@/features/account/account-security-page';
import { NoAccessPage } from '@/features/account/no-access-page';
import { ForgotPasswordPage } from '@/features/auth/forgot-password-page';
import { LoginPage } from '@/features/auth/login-page';
import { RegisterPage } from '@/features/auth/register-page';
import { ResetPasswordPage } from '@/features/auth/reset-password-page';
import { VerifyEmailPage } from '@/features/auth/verify-email-page';
import { AcceptInvitationPage } from '@/features/invitations/accept-invitation-page';
import { HomeRedirect, RedirectIfAuthenticated, RequireAuth } from './guards';
import { NotFoundPage } from './not-found-page';
import { portalRoutes } from './portal-routes';

export const routes = [
  {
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
            <LoginPage />
          </RedirectIfAuthenticated>
        ),
      },
      {
        path: '/register',
        element: (
          <RedirectIfAuthenticated>
            <RegisterPage />
          </RedirectIfAuthenticated>
        ),
      },
      { path: '/verify-email', element: <VerifyEmailPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/invitations/accept', element: <AcceptInvitationPage /> },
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
