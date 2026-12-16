import { Module } from '@nestjs/common';
import { PatientsModule } from '../patients/patients.module';
import { ConsentFhirSyncHandler } from './consent-fhir-sync.handler';
import { ConsentPolicyService } from './consent-policy.service';
import { AdminConsentController, ConsentController } from './consent.controller';
import { ConsentService } from './consent.service';

@Module({
  imports: [PatientsModule],
  controllers: [ConsentController, AdminConsentController],
  providers: [ConsentService, ConsentPolicyService, ConsentFhirSyncHandler],
  exports: [ConsentService, ConsentPolicyService],
})
export class ConsentModule {}
