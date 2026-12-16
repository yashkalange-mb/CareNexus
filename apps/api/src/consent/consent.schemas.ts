import Joi from 'joi';
import { uuid } from '../common/validation/common.schemas';

export interface DecisionInput {
  documentVersionId: string;
  decision: 'ACCEPTED' | 'DECLINED';
}
export const decisionSchema = Joi.object<DecisionInput>({
  documentVersionId: uuid.required(),
  decision: Joi.string().valid('ACCEPTED', 'DECLINED').required(),
});

export const orgQuerySchema = Joi.object<{ organizationId?: string }>({ organizationId: uuid });
export const requiredOrgQuerySchema = Joi.object<{ organizationId: string }>({ organizationId: uuid.required() });

export interface CreateDocumentInput {
  organizationId: string;
  type: 'TREATMENT' | 'PRIVACY_NOTICE' | 'DATA_SHARING' | 'COMMUNICATIONS';
  title: string;
  requiredForOnboarding: boolean;
  content: string;
  policyVersion: string;
}
export const createDocumentSchema = Joi.object<CreateDocumentInput>({
  organizationId: uuid.required(),
  type: Joi.string().valid('TREATMENT', 'PRIVACY_NOTICE', 'DATA_SHARING', 'COMMUNICATIONS').required(),
  title: Joi.string().trim().min(3).max(200).required(),
  requiredForOnboarding: Joi.boolean().required(),
  content: Joi.string().trim().min(20).max(50_000).required(),
  policyVersion: Joi.string()
    .trim()
    .pattern(/^[A-Za-z0-9._-]{1,32}$/)
    .required(),
});

export interface DraftVersionInput {
  content: string;
  policyVersion: string;
  materialChange: boolean;
}
export const draftVersionSchema = Joi.object<DraftVersionInput>({
  content: Joi.string().trim().min(20).max(50_000).required(),
  policyVersion: Joi.string()
    .trim()
    .pattern(/^[A-Za-z0-9._-]{1,32}$/)
    .required(),
  materialChange: Joi.boolean().required(),
});
export const editDraftSchema = Joi.object<Partial<DraftVersionInput>>({
  content: Joi.string().trim().min(20).max(50_000),
  policyVersion: Joi.string()
    .trim()
    .pattern(/^[A-Za-z0-9._-]{1,32}$/),
  materialChange: Joi.boolean(),
}).min(1);

export const withdrawSchema = Joi.object<{ reason?: string }>({ reason: Joi.string().trim().max(1000).allow('') });
