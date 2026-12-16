import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Actor } from '../authorization/roles';
import { CurrentActor } from '../common/http/current-actor.decorator';
import { ApiJoiBody } from '../common/validation/api-joi-body.decorator';
import { uuidParam } from '../common/validation/common.schemas';
import { joi } from '../common/validation/joi-validation.pipe';
import { AssignInput, assignSchema, endSchema } from './care-team.schemas';
import { CareTeamService } from './care-team.service';

@ApiTags('care-team')
@Controller()
export class CareTeamController {
  constructor(private readonly careTeam: CareTeamService) {}

  @Get('patients/:id/care-team')
  list(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.careTeam.list(actor, id);
  }

  @Post('patients/:id/care-team')
  @ApiJoiBody(assignSchema)
  assign(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(assignSchema)) body: AssignInput,
  ) {
    return this.careTeam.assign(actor, id, body);
  }

  /** Ends (does not delete) an assignment; a reason is required and the record stays in history. */
  @Delete('patients/:id/care-team/:assignmentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiJoiBody(endSchema)
  async end(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Param('assignmentId', joi(uuidParam)) assignmentId: string,
    @Body(joi(endSchema)) body: { reason: string },
  ): Promise<void> {
    await this.careTeam.end(actor, id, assignmentId, body.reason);
  }

  @Get('care-team/me/patients')
  mine(@CurrentActor() actor: Actor) {
    return this.careTeam.myPatients(actor);
  }
}
