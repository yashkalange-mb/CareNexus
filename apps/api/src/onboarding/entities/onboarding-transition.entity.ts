import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { ActorKind, OnboardingStatus } from '../onboarding-state-machine';

@Entity('onboarding_transitions')
export class OnboardingTransition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  caseId: string;

  @Column({ type: 'varchar', length: 32, nullable: true })
  fromStatus: OnboardingStatus | null;

  @Column({ type: 'varchar', length: 32 })
  toStatus: OnboardingStatus;

  @Column({ type: 'uuid', nullable: true })
  actorUserId: string | null;

  @Column({ type: 'varchar', length: 16 })
  actorKind: ActorKind;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  reason: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
