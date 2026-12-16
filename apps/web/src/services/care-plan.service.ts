import type { Page } from '@/types/api';
import type {
  CarePlanDetail,
  CarePlanStatus,
  CarePlanSummary,
  CareTask,
  Goal,
  GoalStatus,
  TaskStatus,
} from '@/types/care-plans';
import { apiClient } from './api-client';

export type LifecycleAction = 'activate' | 'hold' | 'resume' | 'complete' | 'revoke';

export const carePlanService = {
  async listAssigned(
    params: { organizationId: string; status?: CarePlanStatus; page: number; pageSize: number },
    signal?: AbortSignal,
  ): Promise<Page<CarePlanSummary>> {
    return (await apiClient.get<Page<CarePlanSummary>>('/care-plans', { params, signal })).data;
  },
  async forPatient(patientId: string, signal?: AbortSignal): Promise<CarePlanSummary[]> {
    return (await apiClient.get<CarePlanSummary[]>(`/patients/${patientId}/care-plans`, { signal })).data;
  },
  async get(id: string, signal?: AbortSignal): Promise<CarePlanDetail> {
    return (await apiClient.get<CarePlanDetail>(`/care-plans/${id}`, { signal })).data;
  },
  async create(input: {
    patientProfileId: string;
    title: string;
    description?: string;
    periodStart?: string;
    periodEnd?: string;
  }): Promise<CarePlanDetail> {
    return (await apiClient.post<CarePlanDetail>('/care-plans', input)).data;
  },
  async update(
    id: string,
    input: { title?: string; description?: string; periodStart?: string; periodEnd?: string },
  ): Promise<CarePlanDetail> {
    return (await apiClient.patch<CarePlanDetail>(`/care-plans/${id}`, input)).data;
  },
  async lifecycle(id: string, action: LifecycleAction): Promise<CarePlanDetail> {
    return (await apiClient.post<CarePlanDetail>(`/care-plans/${id}/${action}`)).data;
  },
  async addGoal(
    planId: string,
    input: { description: string; targetDate?: string; priority: 'high' | 'medium' | 'low' },
  ): Promise<Goal> {
    return (await apiClient.post<Goal>(`/care-plans/${planId}/goals`, input)).data;
  },
  async updateGoal(id: string, input: { status?: GoalStatus }): Promise<Goal> {
    return (await apiClient.patch<Goal>(`/goals/${id}`, input)).data;
  },
  async addTask(
    planId: string,
    input: { description: string; priority: 'routine' | 'urgent'; dueDate?: string; owner: 'PATIENT' | 'CARE_TEAM' },
  ): Promise<CareTask> {
    return (await apiClient.post<CareTask>(`/care-plans/${planId}/tasks`, input)).data;
  },
  async updateTask(id: string, input: { status: Exclude<TaskStatus, 'REQUESTED'> }): Promise<CareTask> {
    return (await apiClient.patch<CareTask>(`/tasks/${id}`, input)).data;
  },
  async completeTask(id: string): Promise<CareTask> {
    return (await apiClient.post<CareTask>(`/tasks/${id}/complete`)).data;
  },
  async myTasks(signal?: AbortSignal): Promise<CareTask[]> {
    return (await apiClient.get<CareTask[]>('/tasks/me', { signal })).data;
  },
};
