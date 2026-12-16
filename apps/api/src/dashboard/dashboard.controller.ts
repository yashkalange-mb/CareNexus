import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import Joi from 'joi';
import type { Actor } from '../authorization/roles';
import { CurrentActor } from '../common/http/current-actor.decorator';
import { ApiJoiQuery } from '../common/validation/api-joi-body.decorator';
import { pageQueryKeys, uuid } from '../common/validation/common.schemas';
import { joi } from '../common/validation/joi-validation.pipe';
import { DashboardService } from './dashboard.service';

export const orgQuery = Joi.object<{ organizationId: string }>({ organizationId: uuid.required() });
export const activityQuery = Joi.object<{ organizationId: string; page: number; pageSize: number }>({
  organizationId: uuid.required(),
  ...pageQueryKeys,
});

@ApiTags('dashboards')
@Controller()
export class DashboardController {
  constructor(private readonly dashboards: DashboardService) {}

  @Get('dashboard/clinician')
  @ApiJoiQuery(orgQuery)
  clinician(@CurrentActor() actor: Actor, @Query(joi(orgQuery)) q: { organizationId: string }) {
    return this.dashboards.clinician(actor, q.organizationId);
  }

  @Get('dashboard/coordinator')
  @ApiJoiQuery(orgQuery)
  coordinator(@CurrentActor() actor: Actor, @Query(joi(orgQuery)) q: { organizationId: string }) {
    return this.dashboards.coordinator(actor, q.organizationId);
  }

  @Get('dashboard/admin')
  @ApiJoiQuery(orgQuery)
  admin(@CurrentActor() actor: Actor, @Query(joi(orgQuery)) q: { organizationId: string }) {
    return this.dashboards.admin(actor, q.organizationId);
  }

  @Get('activity')
  @ApiJoiQuery(activityQuery)
  activity(
    @CurrentActor() actor: Actor,
    @Query(joi(activityQuery)) q: { organizationId: string; page: number; pageSize: number },
  ) {
    return this.dashboards.activity(actor, q.organizationId, q.page, q.pageSize);
  }
}
