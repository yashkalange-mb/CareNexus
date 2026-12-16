import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FhirResourceLink } from './entities/fhir-resource-link.entity';
import { IntegrationOperation } from './entities/integration-operation.entity';
import { MedplumHealthProbe } from './medplum-health.probe';
import { MEDPLUM_CLIENT_OVERRIDE, MedplumGateway } from './medplum.gateway';
import { FhirCarePlanService } from './resources/fhir-care-plan.service';
import { FhirCareTeamService } from './resources/fhir-care-team.service';
import { FhirConsentService } from './resources/fhir-consent.service';
import { FhirPatientService } from './resources/fhir-patient.service';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([IntegrationOperation, FhirResourceLink])],
  providers: [
    // Always undefined outside tests; API integration tests override it with Medplum's MockClient test double.
    { provide: MEDPLUM_CLIENT_OVERRIDE, useValue: undefined },
    MedplumGateway,
    MedplumHealthProbe,
    FhirPatientService,
    FhirCareTeamService,
    FhirCarePlanService,
    FhirConsentService,
  ],
  exports: [
    MedplumGateway,
    MedplumHealthProbe,
    FhirPatientService,
    FhirCareTeamService,
    FhirCarePlanService,
    FhirConsentService,
    TypeOrmModule,
  ],
})
export class MedplumModule {}
