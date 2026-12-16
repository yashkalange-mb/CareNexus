import Joi from 'joi';
import { email, pageQueryKeys, uuid } from '../common/validation/common.schemas';
import { ROLES, Role } from '../authorization/roles';

export interface ListUsersQuery {
  organizationId: string;
  page: number;
  pageSize: number;
  search?: string;
  role?: Role;
  status?: 'PENDING_VERIFICATION' | 'ACTIVE' | 'DISABLED';
}
export const listUsersQuery = Joi.object<ListUsersQuery>({
  organizationId: uuid.required(),
  ...pageQueryKeys,
  search: Joi.string().trim().max(100).allow(''),
  role: Joi.string().valid(...ROLES),
  status: Joi.string().valid('PENDING_VERIFICATION', 'ACTIVE', 'DISABLED'),
});

export interface UpdateUserStatusInput {
  organizationId: string;
  status: 'ACTIVE' | 'DISABLED';
  reason: string;
}
export const updateUserStatusSchema = Joi.object<UpdateUserStatusInput>({
  organizationId: uuid.required(),
  status: Joi.string().valid('ACTIVE', 'DISABLED').required(),
  reason: Joi.string().trim().min(3).max(500).required(),
});

export interface GrantMembershipInput {
  email: string;
  role: Role;
}
export const grantMembershipSchema = Joi.object<GrantMembershipInput>({
  email: email.required(),
  role: Joi.string()
    .valid(...ROLES)
    .required(),
});

export interface AuditQuery {
  organizationId: string;
  page: number;
  pageSize: number;
  action?: string;
  outcome?: 'SUCCESS' | 'FAILURE' | 'DENIED';
  from?: Date;
  to?: Date;
}
export const auditQuery = Joi.object<AuditQuery>({
  organizationId: uuid.required(),
  ...pageQueryKeys,
  action: Joi.string()
    .pattern(/^[a-z_.]+$/)
    .max(64),
  outcome: Joi.string().valid('SUCCESS', 'FAILURE', 'DENIED'),
  from: Joi.date().iso(),
  to: Joi.date().iso().min(Joi.ref('from')),
});
