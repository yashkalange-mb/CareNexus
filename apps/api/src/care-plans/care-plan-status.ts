import type { CarePlan, Goal, Task } from '@medplum/fhirtypes';

export type CarePlanStatus = 'DRAFT' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'REVOKED';
export type GoalStatus = 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';
export type TaskStatus = 'REQUESTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type TaskOwner = 'PATIENT' | 'CARE_TEAM';

/** Application status → FHIR R4 status codes (CarePlan.status, Goal.lifecycleStatus, Task.status). */
export const CARE_PLAN_FHIR: Record<CarePlanStatus, CarePlan['status']> = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  ON_HOLD: 'on-hold',
  COMPLETED: 'completed',
  REVOKED: 'revoked',
};
export const GOAL_FHIR: Record<GoalStatus, Goal['lifecycleStatus']> = {
  ACTIVE: 'active',
  ON_HOLD: 'on-hold',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};
export const TASK_FHIR: Record<TaskStatus, Task['status']> = {
  REQUESTED: 'requested',
  IN_PROGRESS: 'in-progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

const invert = <K extends string, V extends string>(m: Record<K, V>) =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => [v, k])) as Record<V, K>;
export const CARE_PLAN_FROM_FHIR = invert(CARE_PLAN_FHIR as Record<CarePlanStatus, string>);
export const GOAL_FROM_FHIR = invert(GOAL_FHIR as Record<GoalStatus, string>);
export const TASK_FROM_FHIR = invert(TASK_FHIR as Record<TaskStatus, string>);

const PLAN_TRANSITIONS: Record<CarePlanStatus, CarePlanStatus[]> = {
  DRAFT: ['ACTIVE', 'REVOKED'],
  ACTIVE: ['ON_HOLD', 'COMPLETED', 'REVOKED'],
  ON_HOLD: ['ACTIVE', 'REVOKED'],
  COMPLETED: [],
  REVOKED: [],
};
const GOAL_TRANSITIONS: Record<GoalStatus, GoalStatus[]> = {
  ACTIVE: ['ON_HOLD', 'COMPLETED', 'CANCELLED'],
  ON_HOLD: ['ACTIVE', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};
const TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  REQUESTED: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export const canTransitionPlan = (from: CarePlanStatus, to: CarePlanStatus) => PLAN_TRANSITIONS[from].includes(to);
export const canTransitionGoal = (from: GoalStatus, to: GoalStatus) => GOAL_TRANSITIONS[from].includes(to);
export const canTransitionTask = (from: TaskStatus, to: TaskStatus) => TASK_TRANSITIONS[from].includes(to);
export const isPlanClosed = (s: CarePlanStatus) => s === 'COMPLETED' || s === 'REVOKED';
