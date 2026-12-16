import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('patient_invitations')
export class PatientInvitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  patientProfileId: string;

  @Column({ type: 'varchar', length: 254 })
  email: string;

  /** HMAC of the token; the token itself only exists in the emailed link. */
  @Column({ type: 'char', length: 64, select: false })
  tokenHash: string;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  acceptedAt: Date | null;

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
