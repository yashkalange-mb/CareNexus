export type CarePlanStatus = 'DRAFT' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'REVOKED';
export type GoalStatus = 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';
export type TaskStatus = 'REQUESTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface CarePlanSummary {
  id: string;
  patientProfileId: string;
  patientName: string;
  title: string;
  status: CarePlanStatus;
  periodStart: string | null;
  periodEnd: string | null;
  updatedAt: string;
  progress: { completed: number; total: number };
}

export interface Goal {
  id: string;
  description: string;
  status: GoalStatus;
  priority: string | null;
  targetDate: string | null;
}

export interface CareTask {
  id: string;
  carePlanId: string;
  planTitle?: string;
  description: string;
  status: TaskStatus;
  priority: 'routine' | 'urgent' | string;
  dueDate: string | null;
  owner: 'PATIENT' | 'CARE_TEAM';
  completedAt: string | null;
}

export interface CarePlanDetail extends CarePlanSummary {
  description: string | null;
  authorName: string | null;
  fhirId: string;
  goals: Goal[];
  tasks: CareTask[];
  canEdit: boolean;
}
