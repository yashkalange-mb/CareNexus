import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type IdentityReviewDecision = 'APPROVED' | 'REJECTED' | 'CORRECTIONS_REQUESTED';

/** A staff review decision. This is an organizational check, not a legal identity verification service. */
@Entity('identity_reviews')
export class IdentityReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  caseId: string;

  @Column({ type: 'uuid' })
  reviewerUserId: string;

  @Column({ type: 'varchar', length: 32 })
  decision: IdentityReviewDecision;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  reason: string | null;

  @Column({ type: 'varchar', length: 64, default: 'STAFF_REVIEW' })
  method: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
