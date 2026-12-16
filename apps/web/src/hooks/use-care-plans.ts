import { useAsyncResource } from '@/hooks/use-async-resource';
import { carePlanService } from '@/services/care-plan.service';
import type { CarePlanStatus } from '@/types/care-plans';

export const useCarePlans = (params: {
  organizationId?: string;
  status?: CarePlanStatus;
  page: number;
  pageSize: number;
}) =>
  useAsyncResource(
    `careplans:${JSON.stringify(params)}`,
    (s) => carePlanService.listAssigned({ ...params, organizationId: params.organizationId! }, s),
    {
      enabled: Boolean(params.organizationId),
    },
  );

export const usePatientCarePlans = (patientId: string | undefined) =>
  useAsyncResource(`careplans:patient:${patientId}`, (s) => carePlanService.forPatient(patientId!, s), {
    enabled: Boolean(patientId),
  });

export const useCarePlanDetails = (id: string | undefined) =>
  useAsyncResource(`careplan:${id}`, (s) => carePlanService.get(id!, s), { enabled: Boolean(id) });

export const usePatientTasks = (enabled = true) =>
  useAsyncResource('tasks:me', (s) => carePlanService.myTasks(s), { enabled });
