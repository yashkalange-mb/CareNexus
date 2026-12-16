import { apiClient } from './api-client';

export interface ReadinessReport {
  status: 'ready' | 'not_ready';
  checks: Record<string, string>;
}

export const healthService = {
  async readiness(signal?: AbortSignal): Promise<ReadinessReport> {
    const res = await apiClient.get<ReadinessReport>('/health/readiness', {
      signal,
      validateStatus: (s) => s === 200 || s === 503,
    });
    return res.data;
  },
};
