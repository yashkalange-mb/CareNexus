import { Module } from '@nestjs/common';
import { MedplumHealthProbe } from '../medplum/medplum-health.probe';
import { HealthController } from './health.controller';
import { HealthService, INTEGRATION_HEALTH_PROBES } from './health.service';

@Module({
  controllers: [HealthController],
  providers: [
    HealthService,
    {
      provide: INTEGRATION_HEALTH_PROBES,
      inject: [MedplumHealthProbe],
      useFactory: (fhir: MedplumHealthProbe) => [fhir],
    },
  ],
  exports: [HealthService],
})
export class HealthModule {}
