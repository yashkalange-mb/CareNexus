import { Injectable } from '@nestjs/common';
import type { CareTeam, Practitioner, Reference } from '@medplum/fhirtypes';
import { IDENTIFIER_SYSTEM, identifier, identifierQuery, ref } from '../fhir-identifiers';
import { MedplumGateway } from '../medplum.gateway';

export interface CareTeamMemberInput {
  userId: string;
  fullName: string;
  responsibility: string;
}

/** Projects CareNexus care-team assignments to FHIR. The projection is never used for authorization. */
@Injectable()
export class FhirCareTeamService {
  constructor(private readonly gateway: MedplumGateway) {}

  /** Idempotently ensures a Practitioner for a staff user (name only; no contact details). */
  async ensurePractitioner(userId: string, fullName: string, organizationId: string): Promise<Reference<Practitioner>> {
    const query = identifierQuery(IDENTIFIER_SYSTEM.practitioner, userId);
    const existing = await this.gateway.execute(
      { operation: 'Practitioner.search', resourceType: 'Practitioner', organizationId },
      (c) => c.searchOne('Practitioner', query),
    );
    const parts = fullName.trim().split(/\s+/);
    const practitioner =
      existing ??
      (await this.gateway.execute(
        { operation: 'Practitioner.create', resourceType: 'Practitioner', organizationId },
        (c) =>
          c.createResourceIfNoneExist<Practitioner>(
            {
              resourceType: 'Practitioner',
              active: true,
              identifier: [identifier(IDENTIFIER_SYSTEM.practitioner, userId)],
              name: [
                {
                  text: fullName,
                  family: parts.length > 1 ? parts[parts.length - 1] : undefined,
                  given: parts.slice(0, -1).length ? parts.slice(0, -1) : parts,
                },
              ],
            },
            query,
          ),
      ));
    return ref(practitioner, fullName);
  }

  /** Creates or replaces the patient's CareTeam so its participants match the active assignments. */
  async upsertCareTeam(
    patientProfileId: string,
    patientFhirId: string,
    organizationId: string,
    members: CareTeamMemberInput[],
  ): Promise<{ id: string; versionId: string }> {
    const participants: NonNullable<CareTeam['participant']> = [];
    for (const m of members) {
      participants.push({
        member: await this.ensurePractitioner(m.userId, m.fullName, organizationId),
        role: [{ text: m.responsibility }],
      });
    }
    const query = identifierQuery(IDENTIFIER_SYSTEM.careTeam, patientProfileId);
    const body: CareTeam = {
      resourceType: 'CareTeam',
      identifier: [identifier(IDENTIFIER_SYSTEM.careTeam, patientProfileId)],
      status: members.length ? 'active' : 'inactive',
      name: 'CareNexus care team',
      subject: { reference: `Patient/${patientFhirId}` },
      participant: participants,
    };
    const existing = await this.gateway.execute(
      { operation: 'CareTeam.search', resourceType: 'CareTeam', organizationId },
      (c) => c.searchOne('CareTeam', query),
    );
    const saved = existing
      ? await this.gateway.execute(
          { operation: 'CareTeam.update', resourceType: 'CareTeam', resourceId: existing.id, organizationId },
          (c) => c.updateResource<CareTeam>({ ...body, id: existing.id }),
        )
      : await this.gateway.execute({ operation: 'CareTeam.create', resourceType: 'CareTeam', organizationId }, (c) =>
          c.createResourceIfNoneExist<CareTeam>(body, query),
        );
    return { id: saved.id, versionId: saved.meta?.versionId ?? '' };
  }
}
