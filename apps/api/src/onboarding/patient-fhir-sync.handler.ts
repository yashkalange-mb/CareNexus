import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { FhirResourceLink } from '../medplum/entities/fhir-resource-link.entity';
import { FhirIntegrationError } from '../medplum/fhir-errors';
import { FhirPatientService } from '../medplum/resources/fhir-patient.service';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity';
import { OutboxService } from '../outbox/outbox.service';
import { PatientProfile } from '../patients/entities/patient-profile.entity';
import { OnboardingCase } from './entities/onboarding-case.entity';
import { FHIR_PATIENT_ENSURE } from './onboarding.service';

/**
 * Creates (idempotently) the FHIR Patient for an activated patient, stores the reference, and then clears the
 * onboarding draft so the FHIR Patient becomes the only copy of the demographics.
 */
@Injectable()
export class PatientFhirSyncHandler implements OnModuleInit {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly outbox: OutboxService,
    private readonly patients: FhirPatientService,
  ) {}

  onModuleInit(): void {
    this.outbox.registerHandler(FHIR_PATIENT_ENSURE, (e) => this.handle(e));
  }

  async handle(event: OutboxEvent): Promise<void> {
    const links = this.dataSource.getRepository(FhirResourceLink);
    const where = { localType: 'PatientProfile', localId: event.aggregateId, resourceType: 'Patient' };
    const link = await links.findOne({ where });
    if (link?.syncStatus === 'SYNCED' && link.fhirId) return;

    const profile = await this.dataSource.getRepository(PatientProfile).findOneByOrFail({ id: event.aggregateId });
    const kase = await this.dataSource.getRepository(OnboardingCase).findOneByOrFail({ patientProfileId: profile.id });
    const d = kase.draft;
    if (!d?.givenName || !d.familyName || !d.birthDate) {
      await links.update(where, { syncStatus: 'FAILED', lastErrorClass: 'missing_demographics' });
      throw Object.assign(new Error('missing demographics'), { retryable: false, errorClass: 'missing_demographics' });
    }
    try {
      const patient = await this.patients.ensurePatient(profile.id, profile.organizationId, {
        givenName: d.givenName,
        familyName: d.familyName,
        birthDate: d.birthDate,
        administrativeGender: d.administrativeGender,
        phone: d.phone,
        preferredLanguage: d.preferredLanguage,
        email: profile.contactEmail,
      });
      await this.dataSource.transaction(async (em) => {
        await em.getRepository(FhirResourceLink).update(where, {
          fhirId: patient.id,
          versionId: patient.versionId,
          syncStatus: 'SYNCED',
          lastErrorClass: null,
          lastSyncedAt: new Date(),
        });
        // The FHIR Patient is now the source of truth for demographics: drop the local copy.
        await em.getRepository(OnboardingCase).update({ id: kase.id }, { draft: null });
      });
    } catch (err) {
      const errorClass = err instanceof FhirIntegrationError ? err.errorClass : 'unknown';
      await links.update(where, { syncStatus: 'FAILED', lastErrorClass: errorClass });
      throw err;
    }
  }
}
