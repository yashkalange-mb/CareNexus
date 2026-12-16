import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';

export type OutboxStatus = 'PENDING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';

/** A remote operation that must follow a committed local change. Payload holds identifiers only — no PHI, no secrets. */
@Entity('outbox_events')
export class OutboxEvent extends BaseEntity {
  @Column({ type: 'varchar', length: 64 })
  type: string;

  @Column({ type: 'varchar', length: 64 })
  aggregateType: string;

  @Column({ type: 'uuid' })
  aggregateId: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  payload: Record<string, string | number | boolean | null>;

  @Column({ type: 'varchar', length: 200 })
  idempotencyKey: string;

  @Column({ type: 'varchar', length: 16, default: 'PENDING' })
  status: OutboxStatus;

  @Column({ type: 'integer', default: 0 })
  attempts: number;

  @Column({ type: 'integer', default: 8 })
  maxAttempts: number;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  nextAttemptAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  lockedAt: Date | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  lastErrorClass: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  processedAt: Date | null;
}
