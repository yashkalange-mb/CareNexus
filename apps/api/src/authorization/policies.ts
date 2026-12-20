import type { Role } from './roles';

/**
 * How a role's permission is scoped for a given action:
 *  - `organization`: any resource of an organization in which the actor holds the role
 *  - `self`: only resources about the actor themself (patient-owned data)
 *  - `careTeam`: only patients for whom the actor has an active care-team assignment
 */
export type Scope = 'organization' | 'self' | 'careTeam';

/**
 * The single source of truth for "who may do what". Roles not listed for an action are denied. ADMIN is deliberately
 * absent from every clinical action: administering an organization does not grant access to clinical records.
 */
export const POLICIES = {
  // Administration
  'organization.users.read': { ADMIN: 'organization' },
  'organization.users.manage': { ADMIN: 'organization' },
  'organization.memberships.manage': { ADMIN: 'organization' },
  'organization.audit.read': { ADMIN: 'organization' },
  'organization.integrations.read': { ADMIN: 'organization' },
  'organization.notifications.read': { ADMIN: 'organization' },
  'organization.staff.read': { ADMIN: 'organization', COORDINATOR: 'organization', CLINICIAN: 'organization' },

  // Dashboards and activity (each computed only from data the role may see)
  'organization.dashboard.read': { ADMIN: 'organization' },
  'coordination.dashboard.read': { COORDINATOR: 'organization' },
  'clinical.dashboard.read': { CLINICIAN: 'organization' },
  'activity.read': { COORDINATOR: 'organization', CLINICIAN: 'organization' },

  // Consent documents
  'consent.documents.manage': { ADMIN: 'organization' },
  'consent.documents.read': {
    ADMIN: 'organization',
    COORDINATOR: 'organization',
    CLINICIAN: 'organization',
    PATIENT: 'organization',
  },

  // Invitations and onboarding
  'invitation.create': { ADMIN: 'organization', COORDINATOR: 'organization' },
  'invitation.read': { ADMIN: 'organization', COORDINATOR: 'organization' },
  // Staff invitations grant only the CLINICIAN role, so coordinators cannot use them to escalate privileges.
  'staffInvitation.create': { ADMIN: 'organization', COORDINATOR: 'organization' },
  'staffInvitation.read': { ADMIN: 'organization', COORDINATOR: 'organization' },
  'onboarding.queue.read': { COORDINATOR: 'organization' },
  'onboarding.case.read': { COORDINATOR: 'organization', CLINICIAN: 'careTeam', PATIENT: 'self' },
  'onboarding.case.update': { PATIENT: 'self' },
  'onboarding.case.review': { COORDINATOR: 'organization' },
  'onboarding.case.activate': { COORDINATOR: 'organization', ADMIN: 'organization' },
  'onboarding.case.cancel': { COORDINATOR: 'organization', ADMIN: 'organization' },

  // Patient records (administrative + demographic)
  'patient.directory.read': { COORDINATOR: 'organization', CLINICIAN: 'careTeam' },
  'patient.profile.read': { PATIENT: 'self', COORDINATOR: 'organization', CLINICIAN: 'careTeam' },
  'patient.profile.update': { PATIENT: 'self', COORDINATOR: 'organization' },
  'patient.activity.read': { COORDINATOR: 'organization', CLINICIAN: 'careTeam' },

  // Care team
  'careTeam.read': { PATIENT: 'self', COORDINATOR: 'organization', CLINICIAN: 'careTeam' },
  'careTeam.manage': { COORDINATOR: 'organization', ADMIN: 'organization' },

  // Consent decisions
  'consent.records.read': { PATIENT: 'self', COORDINATOR: 'organization', CLINICIAN: 'careTeam' },
  'consent.decide': { PATIENT: 'self' },

  // Clinical: care plans, goals, tasks
  'carePlan.read': { PATIENT: 'self', CLINICIAN: 'careTeam' },
  'carePlan.write': { CLINICIAN: 'careTeam' },
  'task.complete': { PATIENT: 'self', CLINICIAN: 'careTeam' },
} as const satisfies Record<string, Partial<Record<Role, Scope>>>;

export type Action = keyof typeof POLICIES;
