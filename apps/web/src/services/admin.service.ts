import type { Page } from '@/types/api';
import type { Role } from '@/types/auth';
import { apiClient } from './api-client';

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'DISABLED';
  emailVerified: boolean;
  lastLoginAt: string | null;
  memberships: Array<{ id: string; role: Role }>;
}
export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  status: string;
  memberCounts: Partial<Record<Role, number>>;
}
export interface AuditEventRow {
  id: string;
  occurredAt: string;
  actorUserId: string | null;
  organizationId: string | null;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  outcome: 'SUCCESS' | 'FAILURE' | 'DENIED';
  correlationId: string | null;
  policyDecision: string | null;
  metadata: Record<string, unknown>;
}
export interface IntegrationHealth {
  fhir: 'ok' | 'degraded' | 'disabled';
  outbox: {
    counts: Array<{ type: string; status: string; count: number }>;
    failed: Array<{
      id: string;
      type: string;
      aggregateType: string;
      attempts: number;
      lastErrorClass: string | null;
      updatedAt: string;
    }>;
  };
  recentFailedOperations: Array<{
    operation: string;
    resourceType: string | null;
    errorClass: string | null;
    httpStatus: number | null;
    createdAt: string;
  }>;
  resourceLinks: Array<{ resourceType: string; syncStatus: string; count: number }>;
}
export interface DeliveryStatus {
  summary: Array<{ kind: string; status: string; count: number }>;
  items: Array<{
    id: string;
    notificationId: string | null;
    kind: string;
    channel: string;
    status: string;
    errorClass: string | null;
    attemptedAt: string;
  }>;
  total: number;
  page: number;
  pageSize: number;
}

export const adminService = {
  organizations: async (signal?: AbortSignal) =>
    (await apiClient.get<OrganizationSummary[]>('/admin/organizations', { signal })).data,
  users: async (
    params: { organizationId: string; page: number; pageSize: number; search?: string; role?: Role; status?: string },
    signal?: AbortSignal,
  ) =>
    (
      await apiClient.get<Page<AdminUser>>('/admin/users', {
        params: { ...params, search: params.search || undefined },
        signal,
      })
    ).data,
  setStatus: async (userId: string, organizationId: string, status: 'ACTIVE' | 'DISABLED', reason: string) =>
    (await apiClient.patch(`/admin/users/${userId}/status`, { organizationId, status, reason })).data,
  grantRole: async (organizationId: string, email: string, role: Role) =>
    (await apiClient.post(`/admin/organizations/${organizationId}/memberships`, { email, role })).data,
  revokeMembership: async (membershipId: string) => {
    await apiClient.delete(`/admin/memberships/${membershipId}`);
  },
  audit: async (
    params: {
      organizationId: string;
      page: number;
      pageSize: number;
      action?: string;
      outcome?: string;
      from?: string;
      to?: string;
    },
    signal?: AbortSignal,
  ) => (await apiClient.get<Page<AuditEventRow>>('/admin/audit-events', { params, signal })).data,
  integrationHealth: async (organizationId: string, signal?: AbortSignal) =>
    (await apiClient.get<IntegrationHealth>('/admin/integrations/health', { params: { organizationId }, signal })).data,
  retryOutbox: async (eventId: string, organizationId: string) => {
    await apiClient.post(`/admin/integrations/outbox/${eventId}/retry`, { organizationId });
  },
  deliveries: async (organizationId: string, page: number, pageSize: number, signal?: AbortSignal) =>
    (
      await apiClient.get<DeliveryStatus>('/admin/notifications', {
        params: { organizationId, page, pageSize },
        signal,
      })
    ).data,
};
