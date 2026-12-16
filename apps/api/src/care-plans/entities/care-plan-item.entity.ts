import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';
import type { GoalStatus, TaskOwner, TaskStatus } from '../care-plan-status';

/** Local reference to a FHIR Goal or Task belonging to a care plan. */
@Entity('care_plan_items')
export class CarePlanItem extends BaseEntity {
  @Column({ type: 'uuid' })
  carePlanId: string;

  @Column({ type: 'varchar', length: 8 })
  kind: 'GOAL' | 'TASK';

  @Column({ type: 'varchar', length: 64, nullable: true })
  fhirId: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  versionId: string | null;

  @Column({ type: 'varchar', length: 16 })
  status: GoalStatus | TaskStatus;

  @Column({ type: 'varchar', length: 16, nullable: true })
  taskOwner: TaskOwner | null;

  @Column({ type: 'uuid' })
  createdByUserId: string;
}
