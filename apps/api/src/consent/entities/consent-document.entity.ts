import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';

export const CONSENT_DOCUMENT_TYPES = ['TREATMENT', 'PRIVACY_NOTICE', 'DATA_SHARING', 'COMMUNICATIONS'] as const;
export type ConsentDocumentType = (typeof CONSENT_DOCUMENT_TYPES)[number];

@Entity('consent_documents')
export class ConsentDocument extends BaseEntity {
  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 32 })
  type: ConsentDocumentType;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'boolean', default: false })
  requiredForOnboarding: boolean;
}
