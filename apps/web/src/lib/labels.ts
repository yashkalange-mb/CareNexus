import { humanize } from './status';

export const RESPONSIBILITY_LABEL: Record<string, string> = {
  PRIMARY_CLINICIAN: 'Primary clinician',
  CLINICIAN: 'Clinician',
  CARE_COORDINATOR: 'Care coordinator',
};

export const LANGUAGE_LABEL: Record<string, string> = {
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  hi: 'Hindi',
  mr: 'Marathi',
  zh: 'Chinese',
};

export const COMMUNICATION_LABEL: Record<string, string> = { EMAIL: 'Email', PHONE: 'Phone call', SMS: 'Text message' };

export const GENDER_LABEL: Record<string, string> = {
  female: 'Female',
  male: 'Male',
  other: 'Other',
  unknown: 'Unknown',
};

export const CONSENT_TYPE_LABEL: Record<string, string> = {
  TREATMENT: 'Treatment & care coordination',
  PRIVACY_NOTICE: 'Privacy notice',
  DATA_SHARING: 'Data sharing',
  COMMUNICATIONS: 'Communications',
};

export const PRIORITY_LABEL: Record<string, string> = {
  high: 'High priority',
  medium: 'Medium priority',
  low: 'Low priority',
  routine: 'Routine',
  urgent: 'Urgent',
};

/** Human-readable audit action names (no PHI is ever part of these). */
export const ACTION_LABEL: Record<string, string> = {
  'auth.login': 'Signed in',
  'auth.logout': 'Signed out',
  'auth.register': 'Account registered',
  'auth.email_verified': 'Email verified',
  'auth.verification_code_issued': 'Verification code sent',
  'auth.password_changed': 'Password changed',
  'auth.password_reset': 'Password reset',
  'auth.password_reset_requested': 'Password reset requested',
  'authorization.denied': 'Access denied',
  'onboarding.transitioned': 'Onboarding status changed',
  'onboarding.activated': 'Patient activated',
  'onboarding.identity_reviewed': 'Identity review decision',
  'onboarding.draft_saved': 'Onboarding information saved',
  'onboarding.case.read': 'Onboarding case viewed',
  'invitation.created': 'Invitation sent',
  'invitation.resent': 'Invitation resent',
  'invitation.revoked': 'Invitation revoked',
  'invitation.accepted': 'Invitation accepted',
  'invitation.read': 'Invitation viewed',
  'invitation.token_rejected': 'Invalid invitation link used',
  'careTeam.assigned': 'Care team member assigned',
  'careTeam.ended': 'Care team assignment ended',
  'patient.viewed': 'Record viewed',
  'patient.updated': 'Profile updated',
  'consent.decision_recorded': 'Consent decision recorded',
  'consent.withdrawn': 'Consent withdrawn',
  'consent.policy_denied': 'Blocked by consent policy',
  'consent.document_created': 'Consent document created',
  'consent.version_drafted': 'Consent version drafted',
  'consent.version_edited': 'Consent draft edited',
  'consent.version_published': 'Consent version published',
  'carePlan.read': 'Care plan viewed',
  'carePlan.write': 'Care plan changed',
  'carePlan.created': 'Care plan created',
  'carePlan.updated': 'Care plan updated',
  'carePlan.status_changed': 'Care plan status changed',
  'goal.created': 'Goal added',
  'goal.updated': 'Goal updated',
  'task.created': 'Task added',
  'task.updated': 'Task updated',
  'task.completed': 'Task completed',
  'membership.granted': 'Role granted',
  'membership.revoked': 'Role revoked',
  'user.status_changed': 'Account status changed',
  'integration.outbox_retry': 'Integration retry requested',
};
export const actionLabel = (action: string) => ACTION_LABEL[action] ?? humanize(action);

export const OUTBOX_TYPE_LABEL: Record<string, string> = {
  'fhir.patient.ensure': 'Create FHIR Patient record',
  'fhir.careteam.sync': 'Sync FHIR CareTeam',
  'fhir.consent.sync': 'Sync FHIR Consent',
  'notification.email': 'Send notification email',
};
export const outboxTypeLabel = (type: string) => OUTBOX_TYPE_LABEL[type] ?? humanize(type);

export const RESOURCE_LABEL: Record<string, string> = {
  Patient: 'Patients',
  CareTeam: 'Care teams',
  CarePlan: 'Care plans',
  Goal: 'Goals',
  Task: 'Tasks',
  Consent: 'Consents',
  Practitioner: 'Practitioners',
};

/** Error classes recorded for integration failures (never raw messages). */
export const ERROR_CLASS_LABEL: Record<string, string> = {
  timeout: 'The service did not respond in time',
  unavailable: 'The service could not be reached',
  rate_limited: 'The service asked us to slow down',
  server_error: 'The service reported an internal error',
  invalid: 'The service rejected the data',
  unauthorized: 'CareNexus could not authenticate with the service',
  not_found: 'The record was not found in the service',
  gone: 'The record was deleted in the service',
  conflict: 'The record was changed concurrently',
  disabled: 'The integration is disabled',
  unknown: 'Unknown error',
};
export const errorClassLabel = (c: string | null | undefined) => (c ? (ERROR_CLASS_LABEL[c] ?? humanize(c)) : '—');

export const READINESS_CHECK_LABEL: Record<string, { label: string; description: string }> = {
  database: { label: 'PostgreSQL', description: 'Application workflows, sessions and audit log' },
  fhir: { label: 'Medplum FHIR service', description: 'Clinical records: care plans, goals, tasks, consents' },
};

export const notificationKindLabel = (kind: string) => humanize(kind);
