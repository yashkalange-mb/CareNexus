import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';
import type { Role } from '../../authorization/roles';
import { User } from '../../identity/entities/user.entity';
import { Organization } from './organization.entity';

export type MembershipStatus = 'ACTIVE' | 'REVOKED';

@Entity('organization_memberships')
export class OrganizationMembership extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, (u) => u.memberships)
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ type: 'varchar', length: 16 })
  role: Role;

  @Column({ type: 'varchar', length: 16, default: 'ACTIVE' })
  status: MembershipStatus;

  @Column({ type: 'uuid', nullable: true })
  grantedByUserId: string | null;

  @Column({ type: 'uuid', nullable: true })
  revokedByUserId: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;
}
