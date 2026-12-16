import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { FhirResourceLink } from '../medplum/entities/fhir-resource-link.entity';
import { FhirIntegrationError } from '../medplum/fhir-errors';
import { FhirCareTeamService } from '../medplum/resources/fhir-care-team.service';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity';
import { OutboxService } from '../outbox/outbox.service';
import { CareTeamService, FHIR_CARE_TEAM_SYNC } from './care-team.service';

/** Publishes the patient's active care team as a FHIR CareTeam once the FHIR Patient exists. */
@Injectable()
export class CareTeamFhirSyncHandler implements OnModuleInit {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly outbox: OutboxService,
    private readonly careTeam: CareTeamService,
    private readonly fhir: FhirCareTeamService,
  ) {}

  onModuleInit(): void {
    this.outbox.registerHandler(FHIR_CARE_TEAM_SYNC, (e) => this.handle(e));
  }

  async handle(event: OutboxEvent): Promise<void> {
    const links = this.dataSource.getRepository(FhirResourceLink);
    const patient = await links.findOne({
      where: { localType: 'PatientProfile', localId: event.aggregateId, resourceType: 'Patient' },
    });
    if (!patient?.fhirId) {
      // The FHIR Patient does not exist yet (not activated or still syncing): try again later.
      throw Object.assign(new Error('patient not synchronised'), { retryable: true, errorClass: 'dependency_pending' });
    }
    const members = (await this.careTeam.members(event.aggregateId)).filter((m) => !m.endedAt);
    const where = { localType: 'PatientProfile', localId: event.aggregateId, resourceType: 'CareTeam' };
    try {
      const saved = await this.fhir.upsertCareTeam(
        event.aggregateId,
        patient.fhirId,
        patient.organizationId,
        members.map((m) => ({ userId: m.userId, fullName: m.fullName, responsibility: m.responsibility })),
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
