import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';

export type OrganizationStatus = 'ACTIVE' | 'SUSPENDED';

@Entity('organizations')
export class Organization extends BaseEntity {
  @Column({ type: 'varchar', length: 200 })
  name: string;

  /** URL-safe unique identifier, used in seed data and admin screens. */
  @Column({ type: 'varchar', length: 64, unique: true })
  slug: string;

  @Column({ type: 'varchar', length: 16, default: 'ACTIVE' })
  status: OrganizationStatus;

  /** Reference to the FHIR Organization resource, once synchronised. */
  @Column({ type: 'varchar', length: 64, nullable: true })
  fhirOrganizationId: string | null;
}
