import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';

export type ConsentVersionStatus = 'DRAFT' | 'PUBLISHED' | 'RETIRED';

/** Immutable once published (database trigger). */
@Entity('consent_document_versions')
export class ConsentDocumentVersion extends BaseEntity {
  @Column({ type: 'uuid' })
  documentId: string;

  @Column({ type: 'integer' })
  version: number;

  @Column({ type: 'varchar', length: 16, default: 'DRAFT' })
  status: ConsentVersionStatus;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'char', length: 64 })
  contentHash: string;

  @Column({ type: 'varchar', length: 32 })
  policyVersion: string;

  /** Material changes require patients to consent again. */
  @Column({ type: 'boolean', default: true })
  materialChange: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  publishedByUserId: string | null;

  @Column({ type: 'uuid', nullable: true })
  createdByUserId: string | null;
}
