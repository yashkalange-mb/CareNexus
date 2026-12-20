import Joi from 'joi';
import { pageQueryKeys, uuid } from '../common/validation/common.schemas';
import type { CarePlanStatus, GoalStatus, TaskOwner, TaskStatus } from './care-plan-status';

const ymd = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD');
const title = Joi.string().trim().min(1).max(200);
const longText = Joi.string().trim().max(2000).allow('');
const shortText = Joi.string().trim().min(1).max(500);

export interface CreatePlanInput {
  patientProfileId: string;
  title: string;
  description?: string;
  periodStart?: string;
  periodEnd?: string;
}
export const createPlanSchema = Joi.object<CreatePlanInput>({
  patientProfileId: uuid.required(),
  title: title.required(),
  description: longText,
  periodStart: ymd,
  // YYYY-MM-DD strings sort like dates. (string().min(ref) would compare lengths and reject every pair.)
  periodEnd: ymd.custom((value: string, helpers) => {
    const start = (helpers.state.ancestors[0] as Partial<CreatePlanInput>).periodStart;
    return start && value < start
      ? helpers.message({ custom: '"periodEnd" must be on or after "periodStart"' })
      : value;
  }),
});

export type UpdatePlanInput = Partial<Omit<CreatePlanInput, 'patientProfileId'>>;
export const updatePlanSchema = Joi.object<UpdatePlanInput>({
  title,
  description: longText,
  periodStart: ymd,
  periodEnd: ymd,
}).min(1);

export type GoalPriority = 'high' | 'medium' | 'low';
export interface AddGoalInput {
  description: string;
  targetDate?: string;
  priority: GoalPriority;
}
export const addGoalSchema = Joi.object<AddGoalInput>({
  description: shortText.required(),
  targetDate: ymd,
  priority: Joi.string().valid('high', 'medium', 'low').default('medium'),
});

export interface UpdateGoalInput {
  status?: GoalStatus;
  description?: string;
  targetDate?: string;
}
export const updateGoalSchema = Joi.object<UpdateGoalInput>({
  status: Joi.string().valid('ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'),
  description: shortText,
  targetDate: ymd,
}).min(1);

export type TaskPriority = 'routine' | 'urgent';
export interface AddTaskInput {
  description: string;
  priority: TaskPriority;
  dueDate?: string;
  owner: TaskOwner;
}
export const addTaskSchema = Joi.object<AddTaskInput>({
  description: shortText.required(),
  priority: Joi.string().valid('routine', 'urgent').default('routine'),
  dueDate: ymd,
  owner: Joi.string().valid('PATIENT', 'CARE_TEAM').required(),
});

export interface UpdateTaskInput {
  status?: Exclude<TaskStatus, 'REQUESTED'>;
  description?: string;
  dueDate?: string;
  priority?: TaskPriority;
}
export const updateTaskSchema = Joi.object<UpdateTaskInput>({
  status: Joi.string().valid('IN_PROGRESS', 'COMPLETED', 'CANCELLED'),
  description: shortText,
  dueDate: ymd,
  priority: Joi.string().valid('routine', 'urgent'),
}).min(1);

export interface ListPlansQuery {
  organizationId: string;
  status?: CarePlanStatus;
  page: number;
  pageSize: number;
}
export const listPlansQuery = Joi.object<ListPlansQuery>({
  organizationId: uuid.required(),
  status: Joi.string().valid('DRAFT', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'REVOKED'),
  ...pageQueryKeys,
  pageSize: Joi.number().integer().min(1).max(50).default(20),
});
