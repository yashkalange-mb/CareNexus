import type { ConsentDocument, ConsentHistoryEntry, ConsentStatus } from '@/types/onboarding';

export interface AdminConsentVersion {
  id: string;
  version: number;
  status: 'DRAFT' | 'PUBLISHED' | 'RETIRED';
  policyVersion: string;
  materialChange: boolean;
  contentHash: string;
  content: string;
  publishedAt: string | null;
}

export interface AdminConsentDocument {
  id: string;
  type: string;
  title: string;
  requiredForOnboarding: boolean;
  versions: AdminConsentVersion[];
}
import { apiClient } from './api-client';

export const consentService = {
  async documents(organizationId: string, signal?: AbortSignal): Promise<ConsentDocument[]> {
    return (await apiClient.get<ConsentDocument[]>('/consent-documents', { params: { organizationId }, signal })).data;
  },
  async decide(documentVersionId: string, decision: 'ACCEPTED' | 'DECLINED'): Promise<ConsentStatus> {
    return (await apiClient.post<ConsentStatus>('/consent-decisions', { documentVersionId, decision })).data;
  },
  async mine(
    organizationId?: string,
    signal?: AbortSignal,
  ): Promise<{ organizationId: string; documents: ConsentStatus[]; history: ConsentHistoryEntry[] }> {
    return (await apiClient.get('/consent/me', { params: { organizationId }, signal })).data;
  },

  async withdraw(documentId: string, reason?: string): Promise<ConsentStatus> {
    return (await apiClient.post<ConsentStatus>(`/consent/${documentId}/withdraw`, { reason })).data;
  },
  async forPatient(
    patientId: string,
    signal?: AbortSignal,
  ): Promise<{ documents: ConsentStatus[]; history: ConsentHistoryEntry[] }> {
    return (await apiClient.get(`/patients/${patientId}/consents`, { signal })).data;
  },
  async adminList(organizationId: string, signal?: AbortSignal): Promise<AdminConsentDocument[]> {
    return (
      await apiClient.get<AdminConsentDocument[]>('/admin/consent-documents', { params: { organizationId }, signal })
    ).data;
  },
  async createDocument(input: {
    organizationId: string;
    type: string;
    title: string;
    requiredForOnboarding: boolean;
    content: string;
    policyVersion: string;
  }): Promise<AdminConsentDocument> {
    return (await apiClient.post<AdminConsentDocument>('/admin/consent-documents', input)).data;
  },
  async draftVersion(
    documentId: string,
    input: { content: string; policyVersion: string; materialChange: boolean },
  ): Promise<void> {
    await apiClient.post(`/admin/consent-documents/${documentId}/versions`, input);
  },
  async editDraft(
    versionId: string,
    input: { content?: string; policyVersion?: string; materialChange?: boolean },
  ): Promise<void> {
    await apiClient.patch(`/admin/consent-versions/${versionId}`, input);
  },
  async publish(versionId: string): Promise<void> {
    await apiClient.post(`/admin/consent-versions/${versionId}/publish`);
  },
};
