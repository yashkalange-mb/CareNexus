import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';
import type { OnboardingStatus } from '../onboarding-state-machine';

/** Information collected during onboarding; held here only until the FHIR Patient exists. */
export interface OnboardingDraft {
  givenName?: string;
  familyName?: string;
  birthDate?: string;
  administrativeGender?: 'male' | 'female' | 'other' | 'unknown';
  phone?: string;
  preferredLanguage?: string;
  communicationPreference?: 'EMAIL' | 'PHONE' | 'SMS';
}

@Entity('onboarding_cases')
export class OnboardingCase extends BaseEntity {
  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  patientProfileId: string;

  @Column({ type: 'varchar', length: 32 })
  status: OnboardingStatus;

  @Column({ type: 'jsonb', nullable: true })
  draft: OnboardingDraft | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  correctionsRequestedReason: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  activatedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  activatedByUserId: string | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  closedReason: string | null;
}
