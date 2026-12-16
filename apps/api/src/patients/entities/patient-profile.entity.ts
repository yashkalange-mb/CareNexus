import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';

export type PatientStatus = 'ONBOARDING' | 'ACTIVE' | 'INACTIVE';
export type CommunicationPreference = 'EMAIL' | 'PHONE' | 'SMS';

/**
 * The application-side patient record. Clinical/demographic data lives in the FHIR Patient; `displayName` and
 * `contactEmail` are a documented projection used for directory search, invitations and notifications.
 */
@Entity('patient_profiles')
export class PatientProfile extends BaseEntity {
  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ type: 'varchar', length: 16, default: 'ONBOARDING' })
  status: PatientStatus;

  @Column({ type: 'varchar', length: 240 })
  displayName: string;

  @Column({ type: 'varchar', length: 254 })
  contactEmail: string;

  @Column({ type: 'varchar', length: 16, nullable: true })
  communicationPreference: CommunicationPreference | null;
}
