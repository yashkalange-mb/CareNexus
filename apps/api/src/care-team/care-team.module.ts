import { Module } from '@nestjs/common';
import { PatientsModule } from '../patients/patients.module';
import { CareTeamFhirSyncHandler } from './care-team-fhir-sync.handler';
import { CareTeamController } from './care-team.controller';
import { CareTeamService } from './care-team.service';

@Module({
  imports: [PatientsModule],
  controllers: [CareTeamController],
  providers: [CareTeamService, CareTeamFhirSyncHandler],
  exports: [CareTeamService],
})
export class CareTeamModule {}
