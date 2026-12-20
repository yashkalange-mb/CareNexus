import Joi from 'joi';
import { email, pageQueryKeys, password, personName, uuid } from '../common/validation/common.schemas';
import { INVITABLE_STAFF_ROLES, InvitableStaffRole } from './entities/staff-invitation.entity';

export interface CreateStaffInvitationInput {
  organizationId: string;
  role: InvitableStaffRole;
  givenName: string;
  familyName: string;
  email: string;
}
export const createStaffInvitationSchema = Joi.object<CreateStaffInvitationInput>({
  organizationId: uuid.required(),
  role: Joi.string()
    .valid(...INVITABLE_STAFF_ROLES)
    .default('CLINICIAN'),
  givenName: personName.required(),
  familyName: personName.required(),
  email: email.required(),
});

export interface ListStaffInvitationsQuery {
  organizationId: string;
  page: number;
  pageSize: number;
}
export const listStaffInvitationsQuery = Joi.object<ListStaffInvitationsQuery>({
  organizationId: uuid.required(),
  ...pageQueryKeys,
});

const token = Joi.string()
  .pattern(/^[A-Za-z0-9_-]{32,128}$/)
  .required();

export const staffTokenBody = Joi.object<{ token: string }>({ token });

export interface AcceptStaffInvitationInput {
  token: string;
  password?: string;
  acceptTerms?: boolean;
}
export const acceptStaffInvitationSchema = Joi.object<AcceptStaffInvitationInput>({
  token,
  password,
  acceptTerms: Joi.boolean(),
});
