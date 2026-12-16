import { Module } from '@nestjs/common';
import { ConsentModule } from '../consent/consent.module';
import { PatientsModule } from '../patients/patients.module';
import { InvitationsController, OnboardingController } from './onboarding.controller';
import { InvitationsService } from './invitations.service';
import { OnboardingService } from './onboarding.service';
import { PatientFhirSyncHandler } from './patient-fhir-sync.handler';

@Module({
  imports: [PatientsModule, ConsentModule],
  controllers: [InvitationsController, OnboardingController],
  providers: [OnboardingService, InvitationsService, PatientFhirSyncHandler],
  exports: [OnboardingService],
})
export class OnboardingModule {}
