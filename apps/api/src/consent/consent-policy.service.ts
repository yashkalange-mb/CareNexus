import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { Actor } from '../authorization/roles';
import { AppException } from '../common/http/app-exception';
import { ErrorCode } from '../common/http/error-codes';
import { CONSENT_POLICY, ConsentGatedOperation } from './consent-policy';
import { ConsentService } from './consent.service';

export interface ConsentPolicyResult {
  allowed: boolean;
  /** e.g. `TREATMENT:ACCEPTED`, `TREATMENT:WITHDRAWN`, `TREATMENT:NOT_APPLICABLE`. */
  reason: string;
}

/** Central consent evaluation. Callers name an operation; the policy map decides what consent it needs. */
@Injectable()
export class ConsentPolicyService {
  constructor(
    private readonly consent: ConsentService,
    private readonly audit: AuditService,
  ) {}

  async evaluate(
    patientProfileId: string,
    organizationId: string,
    operation: ConsentGatedOperation,
  ): Promise<ConsentPolicyResult> {
    const type = CONSENT_POLICY[operation];
    const status = (await this.consent.statusForProfile(patientProfileId, organizationId)).find(
      (s) => s.type === type && s.currentVersionId,
    );
    if (!status) return { allowed: true, reason: `${type}:NOT_APPLICABLE` };
    return { allowed: status.status === 'ACCEPTED', reason: `${type}:${status.status}` };
  }

  /** Throws 409 CONSENT_REQUIRED (audited) when the operation is not permitted by the patient's consent. */
  async require(
    actor: Actor,
    patientProfileId: string,
    organizationId: string,
    operation: ConsentGatedOperation,
  ): Promise<ConsentPolicyResult> {
    const result = await this.evaluate(patientProfileId, organizationId, operation);
    if (!result.allowed) {
      await this.audit.recordSafely({
        action: 'consent.policy_denied',
        outcome: 'DENIED',
        actorUserId: actor.userId,
        organizationId,
        resourceType: 'PatientProfile',
        resourceId: patientProfileId,
        policyDecision: result.reason,
        metadata: { operation },
      });
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONSENT_REQUIRED,
        "This action requires the patient's current consent",
      );
    }
    return result;
  }
}
