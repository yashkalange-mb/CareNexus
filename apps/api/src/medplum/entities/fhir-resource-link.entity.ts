import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';

export type FhirSyncStatus = 'PENDING' | 'SYNCED' | 'FAILED';

/** Maps a local record to its FHIR resource. Stores references and versions only — never clinical content. */
@Entity('fhir_resource_links')
export class FhirResourceLink extends BaseEntity {
  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 64 })
  localType: string;

  @Column({ type: 'uuid' })
  localId: string;

  @Column({ type: 'varchar', length: 64 })
  resourceType: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  fhirId: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  versionId: string | null;

  @Column({ type: 'varchar', length: 16, default: 'PENDING' })
  syncStatus: FhirSyncStatus;

  @Column({ type: 'varchar', length: 64, nullable: true })
  lastErrorClass: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastSyncedAt: Date | null;
}
