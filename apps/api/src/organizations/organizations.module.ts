import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Organization } from './entities/organization.entity';
import { OrganizationsController } from './organizations.controller';
import { OrganizationMembership } from './entities/organization-membership.entity';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([Organization, OrganizationMembership])],
  controllers: [OrganizationsController],
  exports: [TypeOrmModule],
})
export class OrganizationsModule {}
