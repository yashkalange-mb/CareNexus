import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Actor } from '../authorization/roles';
import { CurrentActor } from '../common/http/current-actor.decorator';
import { ApiJoiBody, ApiJoiQuery } from '../common/validation/api-joi-body.decorator';
import { uuidParam } from '../common/validation/common.schemas';
import { joi } from '../common/validation/joi-validation.pipe';
import {
  activityQuery,
  DirectoryQuery,
  directoryQuery,
  meQuery,
  SelfServiceUpdate,
  selfServiceSchema,
} from './patients.schemas';
import { PatientsService } from './patients.service';

@ApiTags('patients')
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  @ApiJoiQuery(directoryQuery)
  directory(@CurrentActor() actor: Actor, @Query(joi(directoryQuery)) q: DirectoryQuery) {
    return this.patients.directory(actor, q);
  }

  @Get('me')
  @ApiJoiQuery(meQuery)
  async me(@CurrentActor() actor: Actor, @Query(joi(meQuery)) q: { organizationId?: string }) {
    return this.patients.profile(actor, await this.patients.ownProfileId(actor, q.organizationId));
  }

  @Patch('me')
  @ApiJoiBody(selfServiceSchema)
  updateMe(
    @CurrentActor() actor: Actor,
    @Query(joi(meQuery)) q: { organizationId?: string },
    @Body(joi(selfServiceSchema)) body: SelfServiceUpdate,
  ) {
    return this.patients.updateOwn(actor, q.organizationId, body);
  }

  @Get(':id')
  profile(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.patients.profile(actor, id);
  }

  @Get(':id/activity')
  @ApiJoiQuery(activityQuery)
  activity(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Query(joi(activityQuery)) q: { page: number; pageSize: number },
  ) {
    return this.patients.activity(actor, id, q.page, q.pageSize);
  }
}
