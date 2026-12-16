import { Column, Entity, OneToMany } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';
import { OrganizationMembership } from '../../organizations/entities/organization-membership.entity';

export type UserStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'DISABLED';

@Entity('users')
export class User extends BaseEntity {
  /** Always stored normalised (trimmed, lower-case). */
  @Column({ type: 'varchar', length: 254 })
  email: string;

  @Column({ type: 'varchar', length: 120 })
  fullName: string;

  /** Argon2id PHC string. Never serialised to API responses. */
  @Column({ type: 'text', select: false })
  passwordHash: string;

  @Column({ type: 'varchar', length: 32, default: 'PENDING_VERIFICATION' })
  status: UserStatus;

  @Column({ type: 'timestamptz', nullable: true })
  emailVerifiedAt: Date | null;

  /** Incremented to revoke every existing session of this user. */
  @Column({ type: 'integer', default: 1 })
  sessionVersion: number;

  @Column({ type: 'integer', default: 0 })
  failedLoginCount: number;

  @Column({ type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  passwordChangedAt: Date | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  termsVersion: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  termsAcceptedAt: Date | null;

  @OneToMany(() => OrganizationMembership, (m) => m.user)
  memberships?: OrganizationMembership[];
}
