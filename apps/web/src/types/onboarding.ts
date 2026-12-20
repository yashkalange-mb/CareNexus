export type OnboardingStatus =
  | 'INVITED'
  | 'EMAIL_PENDING'
  | 'EMAIL_VERIFIED'
  | 'INFORMATION_PENDING'
  | 'IDENTITY_REVIEW_PENDING'
  | 'CONSENT_PENDING'
  | 'READY_FOR_ACTIVATION'
  | 'ACTIVE'
  | 'REJECTED'
  | 'CANCELLED';

export type QueueFilter =
  'AWAITING_PATIENT' | 'AWAITING_REVIEW' | 'CONSENT_PENDING' | 'READY_FOR_ACTIVATION' | 'ACTIVE' | 'CLOSED';

export interface OnboardingDraft {
  givenName?: string;
  familyName?: string;
  birthDate?: string;
  administrativeGender?: 'male' | 'female' | 'other' | 'unknown';
  phone?: string;
  preferredLanguage?: string;
  communicationPreference?: 'EMAIL' | 'PHONE' | 'SMS';
}

export interface ConsentStatus {
  documentId: string;
  type: string;
  title: string;
  requiredForOnboarding: boolean;
  currentVersionId: string | null;
  currentVersion: number | null;
  status: 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN' | 'NOT_DECIDED' | 'RECONSENT_REQUIRED';
  decidedVersion: number | null;
  decidedAt: string | null;
}

export interface OnboardingCase {
  id: string;
  organizationId: string;
  patientProfileId: string;
  status: OnboardingStatus;
  patientName: string;
  email: string;
  draft: OnboardingDraft | null;
  correctionsRequestedReason: string | null;
  closedReason: string | null;
  submittedAt: string | null;
  activatedAt: string | null;
  fhirSync: { status: 'PENDING' | 'SYNCED' | 'FAILED'; errorClass: string | null } | null;
  transitions: Array<{
    from: OnboardingStatus | null;
    to: OnboardingStatus;
    actorKind: 'PATIENT' | 'STAFF' | 'SYSTEM';
    reason: string | null;
    at: string;
  }>;
  identityReviews: Array<{
    decision: 'APPROVED' | 'REJECTED' | 'CORRECTIONS_REQUESTED';
    reason: string | null;
    at: string;
  }>;
  consents: ConsentStatus[];
}

export interface QueueItem {
  id: string;
  patientProfileId: string;
  patientName: string;
  email: string;
  status: OnboardingStatus;
  submittedAt: string | null;
  updatedAt: string;
}

export interface Invitation {
  id: string;
  patientProfileId: string;
  caseId: string | null;
  patientName: string;
  email: string;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED' | 'SUPERSEDED';
  deliveryStatus: 'PENDING' | 'SENT' | 'FAILED';
  expiresAt: string;
  createdAt: string;
}

export interface StaffInvitation {
  id: string;
  role: 'CLINICIAN';
  name: string;
  email: string;
  status: Invitation['status'];
  deliveryStatus: Invitation['deliveryStatus'];
  expiresAt: string;
  createdAt: string;
}

/** What the public accept page learns from a valid invitation token. */
export interface InvitationPreview {
  organizationName: string;
  givenName: string;
  email: string;
  accountExists: boolean;
  signedInAsInvitee: boolean;
}

export interface ConsentDocument {
  documentId: string;
  type: string;
  title: string;
  requiredForOnboarding: boolean;
  versionId: string;
  version: number;
  policyVersion: string;
  publishedAt: string | null;
  content: string;
  contentHash: string;
}

export interface ConsentHistoryEntry {
  id: string;
  documentId: string;
  documentTitle: string;
  version: number;
  decision: 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN';
  decidedAt: string;
  captureMethod: string;
  policyVersion: string;
  actorIsPatient: boolean;
  withdrawalReason: string | null;
}
