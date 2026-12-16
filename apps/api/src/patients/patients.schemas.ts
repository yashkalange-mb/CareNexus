import Joi from 'joi';
import { pageQueryKeys, uuid } from '../common/validation/common.schemas';
import { ONBOARDING_STATUSES, OnboardingStatus } from '../onboarding/onboarding-state-machine';

export interface DirectoryQuery {
  organizationId: string;
  page: number;
  pageSize: number;
  search?: string;
  status?: 'ONBOARDING' | 'ACTIVE' | 'INACTIVE';
  onboardingStatus?: OnboardingStatus;
  sort: 'name' | '-updated';
}
export const directoryQuery = Joi.object<DirectoryQuery>({
  organizationId: uuid.required(),
  ...pageQueryKeys,
  search: Joi.string().trim().max(100).allow(''),
  status: Joi.string().valid('ONBOARDING', 'ACTIVE', 'INACTIVE'),
  onboardingStatus: Joi.string().valid(...ONBOARDING_STATUSES),
  sort: Joi.string().valid('name', '-updated').default('name'),
});

export interface SelfServiceUpdate {
  phone?: string;
  preferredLanguage?: string;
  communicationPreference?: 'EMAIL' | 'PHONE' | 'SMS';
}
export const selfServiceSchema = Joi.object<SelfServiceUpdate>({
  phone: Joi.string().pattern(/^\+[1-9]\d{6,14}$/, 'E.164 phone number'),
  preferredLanguage: Joi.string().pattern(/^[a-z]{2,3}(-[A-Z]{2})?$/, 'language tag'),
  communicationPreference: Joi.string().valid('EMAIL', 'PHONE', 'SMS'),
}).min(1);

export const activityQuery = Joi.object<{ page: number; pageSize: number }>(pageQueryKeys);
export const meQuery = Joi.object<{ organizationId?: string }>({ organizationId: uuid });
