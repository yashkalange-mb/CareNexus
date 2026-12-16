import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';
import type { CarePlanStatus } from '../care-plan-status';

/** Local reference to a FHIR CarePlan (no clinical text). `status` mirrors the FHIR status. */
@Entity('care_plan_records')
export class CarePlanRecord extends BaseEntity {
  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  patientProfileId: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  fhirId: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  versionId: string | null;

  @Column({ type: 'varchar', length: 16 })
  status: CarePlanStatus;

  @Column({ type: 'uuid' })
  createdByUserId: string;
}
