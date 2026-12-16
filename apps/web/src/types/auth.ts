export type Role = 'PATIENT' | 'CLINICIAN' | 'COORDINATOR' | 'ADMIN';

export interface Membership {
  id: string;
  organizationId: string;
  organizationName: string;
  role: Role;
}

export interface CurrentUser {
  id: string;
  email: string;
  fullName: string;
  status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'DISABLED';
  emailVerified: boolean;
  memberships: Membership[];
}

export interface GenericAccepted {
  message: string;
}
