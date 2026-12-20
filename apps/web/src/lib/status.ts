/**
 * Centralized status vocabularies. Each domain keeps its own labels so a code is never displayed with the meaning of
 * another domain (e.g. an "on hold" care plan must never read "Withdrawn"). Unknown codes fall back to a humanized
 * label rather than a raw enum.
 */
export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'primary';

export interface StatusMeta {
  label: string;
  tone: StatusTone;
  /** Optional plain-language explanation, used in tooltips and patient-facing copy. */
  hint?: string;
}

type Vocabulary = Record<string, StatusMeta>;

const onboarding: Vocabulary = {
  INVITED: { label: 'Invited', tone: 'neutral', hint: 'Invitation sent; the patient has not created an account yet.' },
  EMAIL_PENDING: { label: 'Email not verified', tone: 'neutral', hint: 'Waiting for the patient to verify their email.' },
  EMAIL_VERIFIED: { label: 'Email verified', tone: 'info' },
  INFORMATION_PENDING: {
    label: 'Awaiting information',
    tone: 'warning',
    hint: 'Waiting for the patient to submit their details.',
  },
  IDENTITY_REVIEW_PENDING: {
    label: 'Awaiting review',
    tone: 'info',
    hint: 'A care coordinator needs to review the submitted details.',
  },
  CONSENT_PENDING: { label: 'Consent pending', tone: 'warning', hint: 'Waiting for required consent decisions.' },
  READY_FOR_ACTIVATION: {
    label: 'Ready to activate',
    tone: 'primary',
    hint: 'Every prerequisite is met; a coordinator can activate the patient.',
  },
  ACTIVE: { label: 'Active', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

const consent: Vocabulary = {
  ACCEPTED: { label: 'Accepted', tone: 'success' },
  DECLINED: { label: 'Declined', tone: 'neutral' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'warning' },
  NOT_DECIDED: { label: 'Not decided', tone: 'neutral' },
  RECONSENT_REQUIRED: {
    label: 'Review needed',
    tone: 'warning',
    hint: 'The document changed materially since the last decision.',
  },
};

const carePlan: Vocabulary = {
  DRAFT: { label: 'Draft', tone: 'neutral', hint: 'Not yet visible to the patient.' },
  ACTIVE: { label: 'Active', tone: 'success' },
  ON_HOLD: { label: 'On hold', tone: 'warning' },
  COMPLETED: { label: 'Completed', tone: 'info' },
  REVOKED: { label: 'Revoked', tone: 'neutral' },
};

const goal: Vocabulary = {
  ACTIVE: { label: 'In progress', tone: 'primary' },
  ON_HOLD: { label: 'On hold', tone: 'warning' },
  COMPLETED: { label: 'Achieved', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

const task: Vocabulary = {
  REQUESTED: { label: 'Not started', tone: 'neutral' },
  IN_PROGRESS: { label: 'In progress', tone: 'info' },
  COMPLETED: { label: 'Done', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

const patient: Vocabulary = {
  ACTIVE: { label: 'Active', tone: 'success' },
  ONBOARDING: { label: 'Onboarding', tone: 'info' },
  INACTIVE: { label: 'Inactive', tone: 'neutral' },
};

const account: Vocabulary = {
  ACTIVE: { label: 'Active', tone: 'success' },
  PENDING_VERIFICATION: { label: 'Unverified', tone: 'neutral', hint: 'The email address has not been verified.' },
  DISABLED: { label: 'Disabled', tone: 'danger' },
};

const invitation: Vocabulary = {
  PENDING: { label: 'Pending', tone: 'info' },
  ACCEPTED: { label: 'Accepted', tone: 'success' },
  EXPIRED: { label: 'Expired', tone: 'warning' },
  REVOKED: { label: 'Revoked', tone: 'neutral' },
  SUPERSEDED: { label: 'Replaced', tone: 'neutral', hint: 'A newer invitation replaced this one.' },
};

const delivery: Vocabulary = {
  PENDING: { label: 'Queued', tone: 'neutral' },
  SENT: { label: 'Sent', tone: 'success', hint: 'Handed to the email provider. This does not prove it was read.' },
  FAILED: { label: 'Failed', tone: 'danger' },
};

const auditOutcome: Vocabulary = {
  SUCCESS: { label: 'Success', tone: 'success' },
  DENIED: { label: 'Denied', tone: 'danger' },
  FAILURE: { label: 'Failed', tone: 'warning' },
};

const fhirSync: Vocabulary = {
  NOT_CREATED: { label: 'Not created yet', tone: 'neutral' },
  PENDING: { label: 'Syncing', tone: 'info' },
  SYNCED: { label: 'Synced', tone: 'success' },
  FAILED: { label: 'Sync failed', tone: 'danger' },
  UNAVAILABLE: { label: 'Unavailable', tone: 'warning' },
};

const consentVersion: Vocabulary = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  PUBLISHED: { label: 'Published', tone: 'success' },
  RETIRED: { label: 'Retired', tone: 'neutral' },
};

const organization: Vocabulary = {
  ACTIVE: { label: 'Active', tone: 'success' },
  SUSPENDED: { label: 'Suspended', tone: 'warning' },
  INACTIVE: { label: 'Inactive', tone: 'neutral' },
};

const outbox: Vocabulary = {
  PENDING: { label: 'Pending', tone: 'info' },
  PROCESSING: { label: 'Processing', tone: 'info' },
  SUCCEEDED: { label: 'Succeeded', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'danger' },
};

/** Service health (readiness checks, FHIR integration). */
const service: Vocabulary = {
  ok: { label: 'Healthy', tone: 'success' },
  up: { label: 'Healthy', tone: 'success' },
  ready: { label: 'Healthy', tone: 'success' },
  degraded: { label: 'Degraded', tone: 'warning' },
  disabled: { label: 'Disabled', tone: 'neutral', hint: 'Not configured in this environment.' },
  down: { label: 'Unavailable', tone: 'danger' },
  not_ready: { label: 'Unavailable', tone: 'danger' },
};

const identityReview: Vocabulary = {
  APPROVED: { label: 'Approved', tone: 'success' },
  CORRECTIONS_REQUESTED: { label: 'Corrections requested', tone: 'warning' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
};

export const STATUS_VOCABULARIES = {
  onboarding,
  identityReview,
  consent,
  consentDecision: consent,
  carePlan,
  goal,
  task,
  patient,
  account,
  invitation,
  delivery,
  auditOutcome,
  fhirSync,
  consentVersion,
  organization,
  outbox,
  service,
} as const;

export type StatusDomain = keyof typeof STATUS_VOCABULARIES;

/** Turns `SOME_CODE` / `some.code` into "Some code". */
export function humanize(code: string): string {
  const words = code.replace(/[._-]+/g, ' ').trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '—';
}

export function statusMeta(domain: StatusDomain, code: string | null | undefined): StatusMeta {
  if (!code) return { label: 'Unknown', tone: 'neutral' };
  return STATUS_VOCABULARIES[domain][code] ?? { label: humanize(code), tone: 'neutral' };
}

export const statusLabel = (domain: StatusDomain, code: string | null | undefined) => statusMeta(domain, code).label;
