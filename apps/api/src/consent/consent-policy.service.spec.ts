import type { AuditService } from '../audit/audit.service';
import type { ConsentService, ConsentStatusView } from './consent.service';
import { ConsentPolicyService } from './consent-policy.service';

const status = (type: string, s: ConsentStatusView['status'], published = true): ConsentStatusView => ({
  documentId: `doc-${type}`,
  type: type as ConsentStatusView['type'],
  title: type,
  requiredForOnboarding: true,
  currentVersionId: published ? 'v' : null,
  currentVersion: published ? 1 : null,
  status: s,
  decidedVersion: 1,
  decidedAt: null,
});

const actor = { userId: 'clin', memberships: [] };

function service(statuses: ConsentStatusView[]) {
  const audit = { recordSafely: jest.fn() };
  const consent = { statusForProfile: jest.fn().mockResolvedValue(statuses) } as unknown as ConsentService;
  return { svc: new ConsentPolicyService(consent, audit as unknown as AuditService), audit };
}

describe('ConsentPolicyService', () => {
  it('allows clinical writes with current TREATMENT acceptance', async () => {
    await expect(service([status('TREATMENT', 'ACCEPTED')]).svc.evaluate('p', 'o', 'clinical.write')).resolves.toEqual({
      allowed: true,
      reason: 'TREATMENT:ACCEPTED',
    });
  });

  it.each(['WITHDRAWN', 'DECLINED', 'NOT_DECIDED', 'RECONSENT_REQUIRED'] as const)(
    'denies clinical writes when TREATMENT is %s',
    async (s) => {
      const { svc, audit } = service([status('TREATMENT', s)]);
      await expect(svc.require(actor, 'p', 'o', 'clinical.write')).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'CONSENT_REQUIRED' }),
      });
      expect(audit.recordSafely).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'consent.policy_denied', policyDecision: `TREATMENT:${s}` }),
      );
    },
  );

  it('is not applicable when the organization has no published document of that type', async () => {
    await expect(
      service([status('TREATMENT', 'NOT_DECIDED', false)]).svc.evaluate('p', 'o', 'clinical.write'),
    ).resolves.toEqual({ allowed: true, reason: 'TREATMENT:NOT_APPLICABLE' });
  });

  it('does not let an unrelated document decide the outcome', async () => {
    const { svc } = service([status('TREATMENT', 'ACCEPTED'), status('COMMUNICATIONS', 'WITHDRAWN')]);
    await expect(svc.evaluate('p', 'o', 'clinical.write')).resolves.toMatchObject({ allowed: true });
    await expect(svc.evaluate('p', 'o', 'communications.optional')).resolves.toMatchObject({ allowed: false });
  });
});
