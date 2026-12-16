import { Injectable } from '@nestjs/common';
import type { Consent } from '@medplum/fhirtypes';
import { IDENTIFIER_SYSTEM, identifier, identifierQuery } from '../fhir-identifiers';
import { MedplumGateway } from '../medplum.gateway';

export interface ConsentState {
  patientProfileId: string;
  patientFhirId: string;
  documentId: string;
  documentType: string;
  version: number;
  decision: 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN';
  decidedAt: string;
}

const STATUS: Record<ConsentState['decision'], Consent['status']> = {
  ACCEPTED: 'active',
  DECLINED: 'rejected',
  WITHDRAWN: 'inactive',
};

/**
 * One FHIR Consent per patient and document, reflecting the current decision. The authoritative, append-only history
 * stays in PostgreSQL; FHIR keeps its own resource version history.
 */
@Injectable()
export class FhirConsentService {
  constructor(private readonly gateway: MedplumGateway) {}

  async upsert(
    state: ConsentState,
    organizationId: string,
    existingFhirId?: string | null,
  ): Promise<{ id: string; versionId: string }> {
    const key = `${state.patientProfileId}:${state.documentId}`;
    const body: Consent = {
      resourceType: 'Consent',
      identifier: [identifier(IDENTIFIER_SYSTEM.consent, key)],
      status: STATUS[state.decision],
      scope: {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/consentscope',
            code: state.documentType === 'TREATMENT' ? 'treatment' : 'patient-privacy',
          },
        ],
      },
      category: [{ coding: [{ system: 'http://loinc.org', code: '59284-0', display: 'Patient Consent' }] }],
      patient: { reference: `Patient/${state.patientFhirId}` },
      dateTime: state.decidedAt,
      policy: [{ uri: `urn:carenexus:consent-document:${state.documentId}:v${state.version}` }],
      provision: { type: state.decision === 'ACCEPTED' ? 'permit' : 'deny' },
    };
    const query = identifierQuery(IDENTIFIER_SYSTEM.consent, key);
    const saved = existingFhirId
      ? await this.gateway.execute(
          { operation: 'Consent.update', resourceType: 'Consent', resourceId: existingFhirId, organizationId },
          (c) => c.updateResource<Consent>({ ...body, id: existingFhirId }),
        )
      : await this.gateway.execute({ operation: 'Consent.create', resourceType: 'Consent', organizationId }, (c) =>
          c.createResourceIfNoneExist<Consent>(body, query),
        );
    return { id: saved.id, versionId: saved.meta?.versionId ?? '' };
  }
}
