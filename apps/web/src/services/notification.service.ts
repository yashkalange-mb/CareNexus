import type { Page } from '@/types/api';
import { apiClient } from './api-client';

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export const notificationService = {
  async list(
    page: number,
    pageSize: number,
    unread?: boolean,
    signal?: AbortSignal,
  ): Promise<Page<AppNotification> & { unread: number }> {
    return (await apiClient.get('/notifications', { params: { page, pageSize, unread }, signal })).data;
  },
  async markRead(id: string): Promise<AppNotification> {
    return (await apiClient.post<AppNotification>(`/notifications/${id}/read`)).data;
  },
  async markAllRead(): Promise<void> {
    await apiClient.post('/notifications/read-all');
  },
};
