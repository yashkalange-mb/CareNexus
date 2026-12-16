import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';

export type CareTeamResponsibility = 'PRIMARY_CLINICIAN' | 'CLINICIAN' | 'CARE_COORDINATOR';

/** Authorization source of truth for staff ↔ patient relationships. Ended assignments are kept as history. */
@Entity('care_team_assignments')
export class CareTeamAssignment extends BaseEntity {
  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  patientProfileId: string;

  @Column({ type: 'uuid' })
  memberUserId: string;

  @Column({ type: 'varchar', length: 16 })
  memberRole: 'CLINICIAN' | 'COORDINATOR';

  @Column({ type: 'varchar', length: 32 })
  responsibility: CareTeamResponsibility;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  startedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  @Column({ type: 'uuid' })
  assignedByUserId: string;

  @Column({ type: 'uuid', nullable: true })
  endedByUserId: string | null;

  @Column({ type: 'varchar', length: 500 })
  assignmentReason: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  endReason: string | null;
}
