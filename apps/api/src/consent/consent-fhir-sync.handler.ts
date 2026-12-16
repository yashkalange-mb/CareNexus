import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { FhirResourceLink } from '../medplum/entities/fhir-resource-link.entity';
import { FhirIntegrationError } from '../medplum/fhir-errors';
import { FhirConsentService } from '../medplum/resources/fhir-consent.service';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity';
import { OutboxService } from '../outbox/outbox.service';
import { FHIR_CONSENT_SYNC } from './consent.service';

/** Publishes the current consent state of one patient/document as a FHIR Consent. */
@Injectable()
export class ConsentFhirSyncHandler implements OnModuleInit {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly outbox: OutboxService,
    private readonly fhir: FhirConsentService,
  ) {}

  onModuleInit(): void {
    this.outbox.registerHandler(FHIR_CONSENT_SYNC, (e) => this.handle(e));
  }

  async handle(event: OutboxEvent): Promise<void> {
    const documentId = String(event.payload.documentId);
    const links = this.dataSource.getRepository(FhirResourceLink);
    const patient = await links.findOne({
      where: { localType: 'PatientProfile', localId: event.aggregateId, resourceType: 'Patient' },
    });
    if (!patient?.fhirId)
      throw Object.assign(new Error('patient not synchronised'), { retryable: true, errorClass: 'dependency_pending' });

    const [latest] = await this.dataSource.query(
      `SELECT c.id, c.decision, c.decided_at, d.type, v.version
         FROM consent_decisions c JOIN consent_documents d ON d.id = c.document_id
         JOIN consent_document_versions v ON v.id = c.document_version_id
        WHERE c.patient_profile_id = $1 AND c.document_id = $2
        ORDER BY c.decided_at DESC, c.created_at DESC LIMIT 1`,
      [event.aggregateId, documentId],
    );
    if (!latest) return;
    // One link row per decision chain: local id = the latest decision of this patient/document pair.
    const existing: Array<{ fhir_id: string | null }> = await this.dataSource.query(
      `SELECT l.fhir_id FROM fhir_resource_links l JOIN consent_decisions c ON c.id = l.local_id
        WHERE l.local_type = 'ConsentDecision' AND l.resource_type = 'Consent' AND c.patient_profile_id = $1 AND c.document_id = $2 AND l.fhir_id IS NOT NULL
        ORDER BY l.updated_at DESC LIMIT 1`,
      [event.aggregateId, documentId],
    );
    const where = { localType: 'ConsentDecision', localId: latest.id as string, resourceType: 'Consent' };
    try {
      const saved = await this.fhir.upsert(
        {
          patientProfileId: event.aggregateId,
          patientFhirId: patient.fhirId,
          documentId,
          documentType: latest.type,
          version: latest.version,
          decision: latest.decision,
          decidedAt: (latest.decided_at as Date).toISOString(),
        },
        patient.organizationId,
        existing[0]?.fhir_id,
      );
      // The link follows the latest decision of the chain (the FHIR Consent id is unique across links).
      await this.dataSource.query(
        `DELETE FROM fhir_resource_links l USING consent_decisions c
          WHERE c.id = l.local_id AND l.local_type = 'ConsentDecision' AND c.patient_profile_id = $1 AND c.document_id = $2 AND l.local_id <> $3`,
        [event.aggregateId, documentId, latest.id],
      );
      await this.dataSource
        .createQueryBuilder()
        .insert()
        .into(FhirResourceLink)
        .values({
          ...where,
          organizationId: patient.organizationId,
          fhirId: saved.id,
          versionId: saved.versionId,
          syncStatus: 'SYNCED',
          lastSyncedAt: new Date(),
        })
        .orUpdate(
          ['fhir_id', 'version_id', 'sync_status', 'last_error_class', 'last_synced_at', 'updated_at'],
          ['local_type', 'local_id', 'resource_type'],
        )
        .execute();
    } catch (err) {
      const errorClass = err instanceof FhirIntegrationError ? err.errorClass : 'unknown';
      await this.dataSource
        .createQueryBuilder()
        .insert()
        .into(FhirResourceLink)
        .values({ ...where, organizationId: patient.organizationId, syncStatus: 'FAILED', lastErrorClass: errorClass })
        .orUpdate(['sync_status', 'last_error_class', 'updated_at'], ['local_type', 'local_id', 'resource_type'])
        .execute();
      throw err;
    }
  }
}
