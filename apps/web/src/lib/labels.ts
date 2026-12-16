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

/** Human-readable audit action names (no PHI is ever part of these). */
export const ACTION_LABEL: Record<string, string> = {
  'onboarding.transitioned': 'Onboarding status changed',
  'onboarding.activated': 'Patient activated',
  'onboarding.identity_reviewed': 'Identity review decision',
  'onboarding.draft_saved': 'Onboarding information saved',
  'invitation.created': 'Invitation sent',
  'careTeam.assigned': 'Care team member assigned',
  'careTeam.ended': 'Care team assignment ended',
  'patient.viewed': 'Record viewed',
  'patient.updated': 'Profile updated',
  'consent.decision_recorded': 'Consent decision recorded',
  'consent.withdrawn': 'Consent withdrawn',
  'carePlan.created': 'Care plan created',
  'carePlan.updated': 'Care plan updated',
  'carePlan.status_changed': 'Care plan status changed',
  'goal.created': 'Goal added',
  'goal.updated': 'Goal updated',
  'task.created': 'Task added',
  'task.updated': 'Task updated',
  'task.completed': 'Task completed',
  'authorization.denied': 'Access denied',
};
export const actionLabel = (action: string) => ACTION_LABEL[action] ?? action;
