import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type EmailStatus = 'NONE' | 'QUEUED' | 'SENT' | 'FAILED' | 'SKIPPED';

/** In-app notification. Title/message are fixed CareNexus strings — never clinical text or user input. */
@Entity('notifications')
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string | null;

  @Column({ type: 'varchar', length: 48 })
  kind: string;

  @Column({ type: 'varchar', length: 160 })
  title: string;

  @Column({ type: 'varchar', length: 500 })
  message: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  link: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  readAt: Date | null;

  @Column({ type: 'boolean', default: false })
  emailRequested: boolean;

  @Column({ type: 'varchar', length: 16, default: 'NONE' })
  emailStatus: EmailStatus;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
