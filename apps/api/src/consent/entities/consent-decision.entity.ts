import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type ConsentDecisionValue = 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN';

/** Append-only (database trigger). A withdrawal is a new row; history is never rewritten. */
@Entity('consent_decisions')
export class ConsentDecision {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  patientProfileId: string;

  @Column({ type: 'uuid' })
  documentId: string;

  @Column({ type: 'uuid' })
  documentVersionId: string;

  @Column({ type: 'varchar', length: 16 })
  decision: ConsentDecisionValue;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  decidedAt: Date;

  @Column({ type: 'uuid' })
  actorUserId: string;

  @Column({ type: 'varchar', length: 32 })
  captureMethod: 'PORTAL_SELF_SERVICE';

  @Column({ type: 'varchar', length: 32 })
  policyVersion: string;

  @Column({ type: 'uuid', nullable: true })
  supersedesDecisionId: string | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  withdrawalReason: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
