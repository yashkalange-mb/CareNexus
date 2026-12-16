import { Module } from '@nestjs/common';
import { ConsentModule } from '../consent/consent.module';
import { PatientsModule } from '../patients/patients.module';
import { CarePlansController } from './care-plans.controller';
import { CarePlansService } from './care-plans.service';

@Module({
  imports: [PatientsModule, ConsentModule],
  controllers: [CarePlansController],
  providers: [CarePlansService],
  exports: [CarePlansService],
})
export class CarePlansModule {}
