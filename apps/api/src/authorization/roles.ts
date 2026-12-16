export const ROLES = ['PATIENT', 'CLINICIAN', 'COORDINATOR', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export interface ActorMembership {
  organizationId: string;
  role: Role;
}

/** The authenticated caller, resolved from the session on every request. */
export interface Actor {
  userId: string;
  memberships: ActorMembership[];
}
