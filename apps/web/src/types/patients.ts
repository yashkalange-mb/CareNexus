export interface DirectoryItem {
  id: string;
  displayName: string;
  email: string;
  status: 'ONBOARDING' | 'ACTIVE' | 'INACTIVE';
  onboardingStatus: string | null;
  updatedAt: string;
  careTeam: Array<{ fullName: string; responsibility: string }>;
}

export interface Demographics {
  givenName?: string;
  familyName?: string;
  birthDate?: string;
  administrativeGender?: string;
  phone?: string;
  email?: string;
  preferredLanguage?: string;
}

export interface PatientProfile {
  id: string;
  organizationId: string;
  displayName: string;
  email: string;
  status: string;
  communicationPreference: 'EMAIL' | 'PHONE' | 'SMS' | null;
  onboarding: { caseId: string; status: string } | null;
  demographics: Demographics | null;
  demographicsSource: 'fhir' | 'onboarding' | null;
  fhir: {
    status: 'NOT_CREATED' | 'PENDING' | 'SYNCED' | 'FAILED' | 'UNAVAILABLE';
    errorClass: string | null;
    patientId: string | null;
  };
  access: string;
}

export type Responsibility = 'PRIMARY_CLINICIAN' | 'CLINICIAN' | 'CARE_COORDINATOR';

export interface CareTeamMember {
  assignmentId: string;
  userId: string;
  fullName: string;
  memberRole: 'CLINICIAN' | 'COORDINATOR';
  responsibility: Responsibility;
  startedAt: string;
  endedAt: string | null;
  assignmentReason: string;
  endReason: string | null;
}

export interface AssignedPatient {
  patientProfileId: string;
  organizationId: string;
  displayName: string;
  status: string;
  onboardingStatus: string | null;
  responsibility: Responsibility;
  since: string;
}

export interface ActivityItem {
  id: string;
  occurredAt: string;
  action: string;
  outcome: 'SUCCESS' | 'FAILURE' | 'DENIED';
  resourceType: string;
  actorRoles: string[];
}

export interface StaffMember {
  userId: string;
  fullName: string;
  role: 'CLINICIAN' | 'COORDINATOR';
}
