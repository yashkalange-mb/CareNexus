import type { CurrentUser, GenericAccepted } from '@/types/auth';
import { apiClient, resetCsrfToken } from './api-client';

export const authService = {
  async me(signal?: AbortSignal): Promise<CurrentUser> {
    const res = await apiClient.get<CurrentUser>('/auth/me', { signal, skipSessionExpiredHandling: true });
    return res.data;
  },
  async login(email: string, password: string): Promise<CurrentUser> {
    const res = await apiClient.post<CurrentUser>(
      '/auth/login',
      { email, password },
      { skipSessionExpiredHandling: true },
    );
    resetCsrfToken(); // the session id rotated; the next mutation fetches a token bound to the new session
    return res.data;
  },
  async logout(): Promise<void> {
    await apiClient.post('/auth/logout', undefined, { skipSessionExpiredHandling: true });
    resetCsrfToken();
  },
  async register(input: {
    fullName: string;
    email: string;
    password: string;
    acceptTerms: true;
  }): Promise<GenericAccepted> {
    return (await apiClient.post<GenericAccepted>('/auth/register', input)).data;
  },
  async verifyEmail(email: string, code: string): Promise<void> {
    await apiClient.post('/auth/verify-email', { email, code });
  },
  async resendVerification(email: string): Promise<GenericAccepted> {
    return (await apiClient.post<GenericAccepted>('/auth/resend-verification', { email })).data;
  },
  async forgotPassword(email: string): Promise<GenericAccepted> {
    return (await apiClient.post<GenericAccepted>('/auth/forgot-password', { email })).data;
  },
  async resetPassword(token: string, newPassword: string): Promise<void> {
    await apiClient.post('/auth/reset-password', { token, newPassword });
  },
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await apiClient.post('/auth/change-password', { currentPassword, newPassword });
    resetCsrfToken();
  },
};
