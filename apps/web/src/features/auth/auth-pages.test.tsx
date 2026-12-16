import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/api-error';
import { authService } from '@/services/auth.service';
import { authValue, makeUser, renderRoute } from '@/tests/render';
import { ForgotPasswordPage } from './forgot-password-page';
import { LoginPage } from './login-page';
import { RegisterPage } from './register-page';
import { ResetPasswordPage } from './reset-password-page';
import { VerifyEmailPage } from './verify-email-page';

vi.mock('@/services/auth.service', () => ({
  authService: {
    register: vi.fn(),
    verifyEmail: vi.fn(),
    resendVerification: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

beforeEach(() => vi.clearAllMocks());

describe('LoginPage', () => {
  it('validates required fields before calling the API', async () => {
    const login = vi.fn();
    renderRoute(<LoginPage />, { path: '/login', auth: authValue(null, { login }) });
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter your email address')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('signs in and navigates home', async () => {
    const login = vi.fn().mockResolvedValue(makeUser());
    const { router } = renderRoute(<LoginPage />, { path: '/login', auth: authValue(null, { login }) });
    await userEvent.type(screen.getByLabelText(/Email/), 'synthetic.user@example.test');
    await userEvent.type(screen.getByLabelText(/Password/), 'Synthetic-pass-2026');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(login).toHaveBeenCalledWith('synthetic.user@example.test', 'Synthetic-pass-2026');
  });

  it('shows the generic server error', async () => {
    const login = vi.fn().mockRejectedValue(new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password'));
    renderRoute(<LoginPage />, { path: '/login', auth: authValue(null, { login }) });
    await userEvent.type(screen.getByLabelText(/Email/), 'synthetic.user@example.test');
    await userEvent.type(screen.getByLabelText(/Password/), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('explains an expired session', () => {
    renderRoute(<LoginPage />, { path: '/login', auth: authValue(null, { sessionExpired: true }) });
    expect(screen.getByText(/session has ended/)).toBeInTheDocument();
  });
});

describe('RegisterPage', () => {
  it('enforces password rules, matching confirmation and terms', async () => {
    renderRoute(<RegisterPage />, { path: '/register' });
    await userEvent.type(screen.getByLabelText(/Full name/), 'Synthetic Person');
    await userEvent.type(screen.getByLabelText(/^Email/), 'new.person@example.test');
    await userEvent.type(screen.getByLabelText(/^Password/), 'short');
    await userEvent.type(screen.getByLabelText(/Confirm password/), 'different');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Use at least 12 characters')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
    expect(screen.getByText('You must accept the terms to continue')).toBeInTheDocument();
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('submits and continues to email verification', async () => {
    vi.mocked(authService.register).mockResolvedValue({ message: 'ok' });
    const { router } = renderRoute(<RegisterPage />, {
      path: '/register',
      extraRoutes: [{ path: '/verify-email', element: <p>verify</p> }],
    });
    await userEvent.type(screen.getByLabelText(/Full name/), 'Synthetic Person');
    await userEvent.type(screen.getByLabelText(/^Email/), 'new.person@example.test');
    await userEvent.type(screen.getByLabelText(/^Password/), 'Synthetic-pass-2026');
    await userEvent.type(screen.getByLabelText(/Confirm password/), 'Synthetic-pass-2026');
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/verify-email'));
    expect(authService.register).toHaveBeenCalledWith({
      fullName: 'Synthetic Person',
      email: 'new.person@example.test',
      password: 'Synthetic-pass-2026',
      acceptTerms: true,
    });
  });
});

describe('VerifyEmailPage', () => {
  it('requires a 6-digit code', async () => {
    renderRoute(<VerifyEmailPage />, { path: '/verify-email', state: { email: 'a@example.test' } });
    await userEvent.type(screen.getByLabelText(/Verification code/), '12ab');
    await userEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    expect(await screen.findByText('Enter the 6-digit code')).toBeInTheDocument();
    expect(authService.verifyEmail).not.toHaveBeenCalled();
  });

  it('verifies and redirects to sign in', async () => {
    vi.mocked(authService.verifyEmail).mockResolvedValue();
    const { router } = renderRoute(<VerifyEmailPage />, {
      path: '/verify-email',
      state: { email: 'a@example.test' },
      extraRoutes: [{ path: '/login', element: <p>login</p> }],
    });
    await userEvent.type(screen.getByLabelText(/Verification code/), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(authService.verifyEmail).toHaveBeenCalledWith('a@example.test', '123456');
  });

  it('shows the server error for an invalid code', async () => {
    vi.mocked(authService.verifyEmail).mockRejectedValue(
      new ApiError(400, 'VERIFICATION_FAILED', 'The code is invalid or has expired'),
    );
    renderRoute(<VerifyEmailPage />, { path: '/verify-email', state: { email: 'a@example.test' } });
    await userEvent.type(screen.getByLabelText(/Verification code/), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    expect(await screen.findByText('The code is invalid or has expired')).toBeInTheDocument();
  });
});

describe('Password recovery', () => {
  it('shows the generic confirmation after requesting a link', async () => {
    vi.mocked(authService.forgotPassword).mockResolvedValue({
      message: 'If the details are valid, we have sent an email with next steps.',
    });
    renderRoute(<ForgotPasswordPage />, { path: '/forgot-password' });
    await userEvent.type(screen.getByLabelText(/Email/), 'someone@example.test');
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText(/If the details are valid/)).toBeInTheDocument();
  });

  it('reads the token from the URL fragment and submits it', async () => {
    window.history.replaceState(null, '', '/reset-password#token=' + 'A'.repeat(43));
    vi.mocked(authService.resetPassword).mockResolvedValue();
    renderRoute(<ResetPasswordPage />, {
      path: '/reset-password',
      extraRoutes: [{ path: '/login', element: <p>login</p> }],
    });
    await userEvent.type(screen.getByLabelText(/^New password/), 'Brand-new-pass-2026');
    await userEvent.type(screen.getByLabelText(/Confirm new password/), 'Brand-new-pass-2026');
    await userEvent.click(screen.getByRole('button', { name: 'Update password' }));
    await waitFor(() => expect(authService.resetPassword).toHaveBeenCalledWith('A'.repeat(43), 'Brand-new-pass-2026'));
  });

  it('explains an incomplete link', () => {
    window.history.replaceState(null, '', '/reset-password');
    renderRoute(<ResetPasswordPage />, { path: '/reset-password' });
    expect(screen.getByText(/link is incomplete/)).toBeInTheDocument();
  });
});
