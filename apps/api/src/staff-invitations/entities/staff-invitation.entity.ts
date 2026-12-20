import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** Roles that can be granted through an emailed staff invitation. */
export const INVITABLE_STAFF_ROLES = ['CLINICIAN'] as const;
export type InvitableStaffRole = (typeof INVITABLE_STAFF_ROLES)[number];

@Entity('staff_invitations')
export class StaffInvitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 16 })
  role: InvitableStaffRole;

  @Column({ type: 'varchar', length: 254 })
  email: string;

  @Column({ type: 'varchar', length: 120 })
  givenName: string;

  @Column({ type: 'varchar', length: 120 })
  familyName: string;

  /** HMAC of the token; the token itself only exists in the emailed link. */
  @Column({ type: 'char', length: 64, select: false })
  tokenHash: string;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  acceptedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  acceptedByUserId: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  supersededAt: Date | null;

  @Column({ type: 'uuid' })
  invitedByUserId: string;

  @Column({ type: 'varchar', length: 16, default: 'PENDING' })
  deliveryStatus: 'PENDING' | 'SENT' | 'FAILED';

  @Column({ type: 'varchar', length: 64, nullable: true })
  deliveryErrorClass: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
