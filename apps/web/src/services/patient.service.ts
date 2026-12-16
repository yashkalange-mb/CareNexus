import type { Page } from '@/types/api';
import type {
  ActivityItem,
  AssignedPatient,
  CareTeamMember,
  DirectoryItem,
  PatientProfile,
  Responsibility,
  StaffMember,
} from '@/types/patients';
import { apiClient } from './api-client';

export interface DirectoryParams {
  organizationId: string;
  page: number;
  pageSize: number;
  search?: string;
  status?: string;
  onboardingStatus?: string;
  sort?: 'name' | '-updated';
}

export const patientService = {
  async directory(params: DirectoryParams, signal?: AbortSignal): Promise<Page<DirectoryItem>> {
    return (
      await apiClient.get<Page<DirectoryItem>>('/patients', {
        params: { ...params, search: params.search || undefined },
        signal,
      })
    ).data;
  },
  async get(id: string, signal?: AbortSignal): Promise<PatientProfile> {
    return (await apiClient.get<PatientProfile>(`/patients/${id}`, { signal })).data;
  },
  async me(signal?: AbortSignal): Promise<PatientProfile> {
    return (await apiClient.get<PatientProfile>('/patients/me', { signal })).data;
  },
  async updateMe(patch: {
    phone?: string;
    preferredLanguage?: string;
    communicationPreference?: 'EMAIL' | 'PHONE' | 'SMS';
  }): Promise<PatientProfile> {
    return (await apiClient.patch<PatientProfile>('/patients/me', patch)).data;
  },
  async activity(id: string, page: number, pageSize: number, signal?: AbortSignal): Promise<Page<ActivityItem>> {
    return (await apiClient.get<Page<ActivityItem>>(`/patients/${id}/activity`, { params: { page, pageSize }, signal }))
      .data;
  },
};

export const careTeamService = {
  async list(
    patientId: string,
    signal?: AbortSignal,
  ): Promise<{ active: CareTeamMember[]; history: CareTeamMember[] }> {
    return (await apiClient.get(`/patients/${patientId}/care-team`, { signal })).data;
  },
  async assign(
    patientId: string,
    input: { memberUserId: string; responsibility: Responsibility; reason: string },
  ): Promise<CareTeamMember> {
    return (await apiClient.post<CareTeamMember>(`/patients/${patientId}/care-team`, input)).data;
  },
  async end(patientId: string, assignmentId: string, reason: string): Promise<void> {
    await apiClient.delete(`/patients/${patientId}/care-team/${assignmentId}`, { data: { reason } });
  },
  async myPatients(signal?: AbortSignal): Promise<AssignedPatient[]> {
    return (await apiClient.get<AssignedPatient[]>('/care-team/me/patients', { signal })).data;
  },
  async staff(
    organizationId: string,
    role?: 'CLINICIAN' | 'COORDINATOR',
    signal?: AbortSignal,
  ): Promise<StaffMember[]> {
    return (await apiClient.get<StaffMember[]>(`/organizations/${organizationId}/staff`, { params: { role }, signal }))
      .data;
  },
};
