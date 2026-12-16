import type { Page } from '@/types/api';
import type { Invitation, OnboardingCase, OnboardingDraft, QueueFilter, QueueItem } from '@/types/onboarding';
import { apiClient } from './api-client';

export const onboardingService = {
  async mine(signal?: AbortSignal): Promise<OnboardingCase> {
    return (await apiClient.get<OnboardingCase>('/onboarding/me', { signal })).data;
  },
  async saveDraft(patch: OnboardingDraft): Promise<OnboardingCase> {
    return (await apiClient.patch<OnboardingCase>('/onboarding/me', patch)).data;
  },
  async submit(): Promise<OnboardingCase> {
    return (await apiClient.post<OnboardingCase>('/onboarding/me/submit')).data;
  },
  async queue(
    params: { organizationId: string; filter?: QueueFilter; search?: string; page: number; pageSize: number },
    signal?: AbortSignal,
  ): Promise<Page<QueueItem>> {
    return (
      await apiClient.get<Page<QueueItem>>('/onboarding/queue', {
        params: { ...params, search: params.search || undefined },
        signal,
      })
    ).data;
  },
  async detail(id: string, signal?: AbortSignal): Promise<OnboardingCase> {
    return (await apiClient.get<OnboardingCase>(`/onboarding/${id}`, { signal })).data;
  },
  async approve(id: string, note?: string): Promise<OnboardingCase> {
    return (await apiClient.post<OnboardingCase>(`/onboarding/${id}/approve-review`, { note })).data;
  },
  async requestCorrections(id: string, reason: string): Promise<OnboardingCase> {
    return (await apiClient.post<OnboardingCase>(`/onboarding/${id}/request-corrections`, { reason })).data;
  },
  async reject(id: string, reason: string): Promise<OnboardingCase> {
    return (await apiClient.post<OnboardingCase>(`/onboarding/${id}/reject-review`, { reason })).data;
  },
  async activate(id: string): Promise<OnboardingCase> {
    return (await apiClient.post<OnboardingCase>(`/onboarding/${id}/activate`)).data;
  },
  async cancel(id: string, reason: string): Promise<OnboardingCase> {
    return (await apiClient.post<OnboardingCase>(`/onboarding/${id}/cancel`, { reason })).data;
  },
};

export const invitationService = {
  async list(
    params: { organizationId: string; page: number; pageSize: number },
    signal?: AbortSignal,
  ): Promise<Page<Invitation>> {
    return (await apiClient.get<Page<Invitation>>('/invitations', { params, signal })).data;
  },
  async create(input: {
    organizationId: string;
    givenName: string;
    familyName: string;
    email: string;
  }): Promise<Invitation> {
    return (await apiClient.post<Invitation>('/invitations', input)).data;
  },
  async resend(id: string): Promise<Invitation> {
    return (await apiClient.post<Invitation>(`/invitations/${id}/resend`)).data;
  },
  async revoke(id: string): Promise<Invitation> {
    return (await apiClient.post<Invitation>(`/invitations/${id}/revoke`)).data;
  },
  async inspect(token: string): Promise<{
    organizationName: string;
    givenName: string;
    email: string;
    accountExists: boolean;
    signedInAsInvitee: boolean;
  }> {
    return (await apiClient.post('/invitations/inspect', { token })).data;
  },
  async accept(input: {
    token: string;
    password?: string;
    acceptTerms?: boolean;
  }): Promise<{ status: string; requiresEmailVerification: boolean; email: string }> {
    return (await apiClient.post('/invitations/accept', input)).data;
  },
};
