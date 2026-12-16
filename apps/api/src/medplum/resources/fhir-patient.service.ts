import { Injectable } from '@nestjs/common';
import type { ContactPoint, Patient } from '@medplum/fhirtypes';
import { IDENTIFIER_SYSTEM, identifier, identifierQuery, ifMatch } from '../fhir-identifiers';
import { MedplumGateway } from '../medplum.gateway';

/** Demographics CareNexus collects for the interoperable Patient record. Only what the POC workflows need. */
export interface PatientDemographics {
  givenName: string;
  familyName: string;
  birthDate: string;
  administrativeGender?: 'male' | 'female' | 'other' | 'unknown';
  phone?: string;
  email: string;
  preferredLanguage?: string;
}

export interface FhirPatientSnapshot extends PatientDemographics {
  id: string;
  versionId: string;
}

function toResource(base: Partial<Patient>, d: PatientDemographics): Patient {
  const telecom: ContactPoint[] = [{ system: 'email', value: d.email, use: 'home' }];
  if (d.phone) telecom.push({ system: 'phone', value: d.phone, use: 'mobile' });
  return {
    ...base,
    resourceType: 'Patient',
    active: true,
    name: [{ use: 'official', given: [d.givenName], family: d.familyName }],
    birthDate: d.birthDate,
    gender: d.administrativeGender,
    telecom,
    communication: d.preferredLanguage
      ? [{ language: { coding: [{ system: 'urn:ietf:bcp:47', code: d.preferredLanguage }] }, preferred: true }]
      : undefined,
  };
}

export function fromResource(p: Patient): FhirPatientSnapshot {
  const name = p.name?.find((n) => n.use === 'official') ?? p.name?.[0];
  return {
    id: p.id!,
    versionId: p.meta?.versionId ?? '',
    givenName: name?.given?.join(' ') ?? '',
    familyName: name?.family ?? '',
    birthDate: p.birthDate ?? '',
    administrativeGender: p.gender,
    email: p.telecom?.find((t) => t.system === 'email')?.value ?? '',
    phone: p.telecom?.find((t) => t.system === 'phone')?.value,
    preferredLanguage: p.communication?.find((c) => c.preferred)?.language.coding?.[0]?.code,
  };
}

@Injectable()
export class FhirPatientService {
  constructor(private readonly gateway: MedplumGateway) {}

  /**
   * Idempotent: returns the existing Patient carrying the CareNexus identifier if present (e.g. after a retry whose
   * response was lost), otherwise performs a conditional create (atomic on the Medplum server).
   */
  async ensurePatient(
    patientProfileId: string,
    organizationId: string,
    d: PatientDemographics,
  ): Promise<FhirPatientSnapshot> {
    const query = identifierQuery(IDENTIFIER_SYSTEM.patient, patientProfileId);
    const existing = await this.gateway.execute(
      { operation: 'Patient.search', resourceType: 'Patient', organizationId },
      (c) => c.searchOne('Patient', query),
    );
    if (existing) return fromResource(existing);
    const created = await this.gateway.execute(
      { operation: 'Patient.create', resourceType: 'Patient', organizationId },
      (c) =>
        c.createResourceIfNoneExist(
          toResource({ identifier: [identifier(IDENTIFIER_SYSTEM.patient, patientProfileId)] }, d),
          query,
        ),
    );
    return fromResource(created);
  }

  async read(fhirId: string, organizationId?: string): Promise<FhirPatientSnapshot> {
    const p = await this.gateway.execute(
      { operation: 'Patient.read', resourceType: 'Patient', resourceId: fhirId, organizationId },
      (c) => c.readResource('Patient', fhirId),
    );
    return fromResource(p);
  }

  /** Read-modify-write guarded by If-Match: a stale `expectedVersionId` yields a 409 conflict. */
  async update(
    fhirId: string,
    expectedVersionId: string,
    d: PatientDemographics,
    organizationId?: string,
  ): Promise<FhirPatientSnapshot> {
    const ctx = { resourceType: 'Patient', resourceId: fhirId, organizationId };
    const current = await this.gateway.execute({ ...ctx, operation: 'Patient.read' }, (c) =>
      c.readResource('Patient', fhirId),
    );
    const updated = await this.gateway.execute({ ...ctx, operation: 'Patient.update' }, (c) =>
      c.updateResource(toResource(current, d), ifMatch(expectedVersionId)),
    );
    return fromResource(updated);
  }
}
