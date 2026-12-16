import { useAsyncResource } from '@/hooks/use-async-resource';
import { careTeamService, patientService, type DirectoryParams } from '@/services/patient.service';

export const usePatients = (params: Omit<DirectoryParams, 'organizationId'> & { organizationId?: string }) =>
  useAsyncResource(
    `patients:${JSON.stringify(params)}`,
    (s) => patientService.directory({ ...params, organizationId: params.organizationId! }, s),
    {
      enabled: Boolean(params.organizationId),
    },
  );

export const usePatientDetails = (id: string | undefined) =>
  useAsyncResource(`patient:${id}`, (s) => patientService.get(id!, s), { enabled: Boolean(id) });

export const useMyPatientProfile = () => useAsyncResource('patient:me', (s) => patientService.me(s));

export const useCareTeam = (patientId: string | undefined) =>
  useAsyncResource(`careteam:${patientId}`, (s) => careTeamService.list(patientId!, s), {
    enabled: Boolean(patientId),
  });

export const useMyAssignedPatients = () => useAsyncResource('careteam:me', (s) => careTeamService.myPatients(s));

export const useStaff = (organizationId: string | undefined) =>
  useAsyncResource(`staff:${organizationId}`, (s) => careTeamService.staff(organizationId!, undefined, s), {
    enabled: Boolean(organizationId),
  });

export const usePatientActivity = (id: string | undefined, page: number, pageSize = 20) =>
  useAsyncResource(`activity:${id}:${page}`, (s) => patientService.activity(id!, page, pageSize, s), {
    enabled: Boolean(id),
  });
