import Joi from 'joi';
import { email, pageQueryKeys, personName, uuid } from '../common/validation/common.schemas';
import { QUEUE_FILTERS, QueueFilter } from './onboarding-state-machine';
import type { OnboardingDraft } from './entities/onboarding-case.entity';

const today = () => new Date().toISOString().slice(0, 10);
const isoDate = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD');

/** Every field optional: used for save-and-resume. */
export const draftFields = {
  givenName: personName,
  familyName: personName,
  birthDate: isoDate.custom((value: string, helpers) => {
    const d = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || value > today() || value < '1900-01-01') return helpers.error('date.base');
    return value;
  }),
  administrativeGender: Joi.string().valid('male', 'female', 'other', 'unknown'),
  phone: Joi.string().pattern(/^\+[1-9]\d{6,14}$/, 'E.164 phone number'),
  preferredLanguage: Joi.string().pattern(/^[a-z]{2,3}(-[A-Z]{2})?$/, 'language tag'),
  communicationPreference: Joi.string().valid('EMAIL', 'PHONE', 'SMS'),
};

export const draftUpdateSchema = Joi.object<OnboardingDraft>(draftFields).min(1);

/** Completeness rules applied at submission. */
export const submissionSchema = Joi.object<OnboardingDraft>({
  ...draftFields,
  givenName: draftFields.givenName.required(),
  familyName: draftFields.familyName.required(),
  birthDate: draftFields.birthDate.required(),
  phone: draftFields.phone.required(),
  preferredLanguage: draftFields.preferredLanguage.required(),
  communicationPreference: draftFields.communicationPreference.required(),
});

export interface CreateInvitationInput {
  organizationId: string;
  givenName: string;
  familyName: string;
  email: string;
}
export const createInvitationSchema = Joi.object<CreateInvitationInput>({
  organizationId: uuid.required(),
  givenName: personName.required(),
  familyName: personName.required(),
  email: email.required(),
});

export interface ListInvitationsQuery {
  organizationId: string;
  page: number;
  pageSize: number;
}
export const listInvitationsQuery = Joi.object<ListInvitationsQuery>({
  organizationId: uuid.required(),
  ...pageQueryKeys,
});

export const tokenBody = Joi.object<{ token: string }>({
  token: Joi.string()
    .pattern(/^[A-Za-z0-9_-]{32,128}$/)
    .required(),
});

export interface AcceptInvitationInput {
  token: string;
  password?: string;
  acceptTerms?: boolean;
}

export interface QueueQuery {
  organizationId: string;
  filter?: QueueFilter;
  search?: string;
  page: number;
  pageSize: number;
}
export const queueQuery = Joi.object<QueueQuery>({
  organizationId: uuid.required(),
  filter: Joi.string().valid(...Object.keys(QUEUE_FILTERS)),
  search: Joi.string().trim().max(100).allow(''),
  ...pageQueryKeys,
});

export const reasonBody = Joi.object<{ reason: string }>({ reason: Joi.string().trim().min(3).max(1000).required() });
export const optionalNoteBody = Joi.object<{ note?: string }>({ note: Joi.string().trim().max(1000).allow('') });
export const myOnboardingQuery = Joi.object<{ organizationId?: string }>({ organizationId: uuid });
