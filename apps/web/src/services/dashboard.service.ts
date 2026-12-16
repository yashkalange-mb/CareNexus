import type { Page } from '@/types/api';
import { apiClient } from './api-client';

export interface ClinicianDashboard {
  assignedPatients: number;
  carePlansByStatus: Partial<Record<'DRAFT' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'REVOKED', number>>;
  openTasks: { patient: number; careTeam: number };
  activePatientsWithoutPlan: number;
}
export interface CoordinatorDashboard {
  onboardingQueue: Record<
    'AWAITING_PATIENT' | 'AWAITING_REVIEW' | 'CONSENT_PENDING' | 'READY_FOR_ACTIVATION' | 'ACTIVE' | 'CLOSED',
    number
  >;
  pendingInvitations: number;
  failedInvitationDeliveries: number;
  activePatientsWithoutCareTeam: number;
}
export interface AdminDashboard {
  membersByRole: Partial<Record<'PATIENT' | 'CLINICIAN' | 'COORDINATOR' | 'ADMIN', number>>;
  usersByStatus: Partial<Record<'ACTIVE' | 'PENDING_VERIFICATION' | 'DISABLED', number>>;
  pendingInvitations: number;
  failedOutboxEvents: number;
  failedEmailDeliveries7d: number;
  deniedRequests7d: number;
  fhir: 'ok' | 'degraded' | 'disabled';
}
export interface ActivityEntry {
  id: string;
  occurredAt: string;
  action: string;
  detail: string | null;
  patientProfileId: string | null;
  patientName: string | null;
  actorName: string;
}

export const dashboardService = {
  clinician: async (organizationId: string, signal?: AbortSignal) =>
    (await apiClient.get<ClinicianDashboard>('/dashboard/clinician', { params: { organizationId }, signal })).data,
  coordinator: async (organizationId: string, signal?: AbortSignal) =>
    (await apiClient.get<CoordinatorDashboard>('/dashboard/coordinator', { params: { organizationId }, signal })).data,
  admin: async (organizationId: string, signal?: AbortSignal) =>
    (await apiClient.get<AdminDashboard>('/dashboard/admin', { params: { organizationId }, signal })).data,
  activity: async (organizationId: string, page: number, pageSize: number, signal?: AbortSignal) =>
    (await apiClient.get<Page<ActivityEntry>>('/activity', { params: { organizationId, page, pageSize }, signal }))
      .data,
};
