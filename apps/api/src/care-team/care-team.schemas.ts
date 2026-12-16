import Joi from 'joi';
import { uuid } from '../common/validation/common.schemas';
import type { CareTeamResponsibility } from './entities/care-team-assignment.entity';

export interface AssignInput {
  memberUserId: string;
  responsibility: CareTeamResponsibility;
  reason: string;
}
export const assignSchema = Joi.object<AssignInput>({
  memberUserId: uuid.required(),
  responsibility: Joi.string().valid('PRIMARY_CLINICIAN', 'CLINICIAN', 'CARE_COORDINATOR').required(),
  reason: Joi.string().trim().min(3).max(500).required(),
});

export const endSchema = Joi.object<{ reason: string }>({ reason: Joi.string().trim().min(3).max(500).required() });
