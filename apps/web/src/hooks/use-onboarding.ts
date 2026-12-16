import { useAsyncResource } from '@/hooks/use-async-resource';
import { consentService } from '@/services/consent.service';
import { invitationService, onboardingService } from '@/services/onboarding.service';
import type { QueueFilter } from '@/types/onboarding';

export const useMyOnboarding = (enabled = true) =>
  useAsyncResource('onboarding:me', (s) => onboardingService.mine(s), { enabled });

export const useOnboardingQueue = (params: {
  organizationId?: string;
  filter?: QueueFilter;
  search?: string;
  page: number;
  pageSize: number;
}) =>
  useAsyncResource(
    `onboarding:queue:${JSON.stringify(params)}`,
    (s) => onboardingService.queue({ ...params, organizationId: params.organizationId! }, s),
    { enabled: Boolean(params.organizationId) },
  );

export const useOnboardingCase = (id: string | undefined) =>
  useAsyncResource(`onboarding:case:${id}`, (s) => onboardingService.detail(id!, s), { enabled: Boolean(id) });

export const useInvitations = (params: { organizationId?: string; page: number; pageSize: number }) =>
  useAsyncResource(
    `invitations:${JSON.stringify(params)}`,
    (s) => invitationService.list({ ...params, organizationId: params.organizationId! }, s),
    {
      enabled: Boolean(params.organizationId),
    },
  );

export const useConsentDocuments = (organizationId: string | undefined) =>
  useAsyncResource(`consent:docs:${organizationId}`, (s) => consentService.documents(organizationId!, s), {
    enabled: Boolean(organizationId),
  });

export const useConsentHistory = (organizationId?: string) =>
  useAsyncResource(`consent:me:${organizationId}`, (s) => consentService.mine(organizationId, s));
