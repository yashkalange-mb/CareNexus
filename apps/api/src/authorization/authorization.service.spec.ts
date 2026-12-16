import type { AuditService } from '../audit/audit.service';
import { AppException } from '../common/http/app-exception';
import { AuthorizationService, ResourceContext } from './authorization.service';
import type { Action } from './policies';
import type { Actor, Role } from './roles';

const ORG_A = 'org-a';
const ORG_B = 'org-b';
const audit = { recordSafely: jest.fn() } as unknown as AuditService;
const svc = new AuthorizationService(audit);

const actor = (userId: string, role: Role, org = ORG_A): Actor => ({
  userId,
  memberships: [{ organizationId: org, role }],
});

const patientA = actor('patient-a', 'PATIENT');
const clinician = actor('clinician-1', 'CLINICIAN');
const coordinator = actor('coord-1', 'COORDINATOR');
const admin = actor('admin-1', 'ADMIN');
const adminB = actor('admin-b', 'ADMIN', ORG_B);

const patientAResource: ResourceContext = {
  organizationId: ORG_A,
  patientUserId: 'patient-a',
  careTeamUserIds: ['clinician-1'],
};
const patientBResource: ResourceContext = { organizationId: ORG_A, patientUserId: 'patient-b', careTeamUserIds: [] };

const cases: Array<[string, Actor, Action, ResourceContext, boolean]> = [
  ['patient reads own profile', patientA, 'patient.profile.read', patientAResource, true],
  ['patient cannot read another patient profile', patientA, 'patient.profile.read', patientBResource, false],
  ['patient cannot read another patient care plan', patientA, 'carePlan.read', patientBResource, false],
  ['patient cannot complete another patient task', patientA, 'task.complete', patientBResource, false],
  ['patient cannot read another patient consents', patientA, 'consent.records.read', patientBResource, false],
  ['assigned clinician reads care plan', clinician, 'carePlan.read', patientAResource, true],
  ['unassigned clinician cannot read care plan', clinician, 'carePlan.read', patientBResource, false],
  ['clinician cannot manage care team (no self-assignment)', clinician, 'careTeam.manage', patientBResource, false],
  ['coordinator cannot read care plan', coordinator, 'carePlan.read', patientAResource, false],
  ['coordinator cannot write care plan', coordinator, 'carePlan.write', patientAResource, false],
  ['coordinator reviews onboarding in org', coordinator, 'onboarding.case.review', patientAResource, true],
  ['admin cannot read care plan', admin, 'carePlan.read', patientAResource, false],
  ['admin cannot read patient profile', admin, 'patient.profile.read', patientAResource, false],
  ['admin manages memberships in own org', admin, 'organization.memberships.manage', { organizationId: ORG_A }, true],
  ['admin of org B cannot manage org A', adminB, 'organization.memberships.manage', { organizationId: ORG_A }, false],
  [
    'clinician of org A cannot touch org B patient',
    clinician,
    'carePlan.read',
    { organizationId: ORG_B, patientUserId: 'x', careTeamUserIds: ['clinician-1'] },
    false,
  ],
];

describe('AuthorizationService policy matrix', () => {
  it.each(cases)('%s', (_name, who, action, resource, expected) => {
    expect(svc.decide(who, action, resource).allowed).toBe(expected);
  });

  it('authorize() throws 403 and audits denials', async () => {
    await expect(svc.authorize(patientA, 'carePlan.read', patientBResource)).rejects.toBeInstanceOf(AppException);
    expect(audit.recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'authorization.denied', outcome: 'DENIED', actorUserId: 'patient-a' }),
    );
  });

  it('organizationsFor lists only organizations with a permitted role', () => {
    const multi: Actor = {
      userId: 'u',
      memberships: [
        { organizationId: ORG_A, role: 'ADMIN' },
        { organizationId: ORG_B, role: 'CLINICIAN' },
      ],
    };
    expect(svc.organizationsFor(multi, 'organization.users.read')).toEqual([ORG_A]);
    expect(svc.organizationsFor(multi, 'patient.directory.read', ['careTeam'])).toEqual([ORG_B]);
  });
});
