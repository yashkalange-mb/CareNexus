import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import type { Actor } from '../authorization/roles';
import { CurrentActor } from '../common/http/current-actor.decorator';
import { Public } from '../common/http/public.decorator';
import { ApiJoiBody, ApiJoiQuery } from '../common/validation/api-joi-body.decorator';
import { uuidParam } from '../common/validation/common.schemas';
import { joi } from '../common/validation/joi-validation.pipe';
import {
  AcceptStaffInvitationInput,
  acceptStaffInvitationSchema,
  CreateStaffInvitationInput,
  createStaffInvitationSchema,
  ListStaffInvitationsQuery,
  listStaffInvitationsQuery,
  staffTokenBody,
} from './staff-invitations.schemas';
import { StaffInvitationsService } from './staff-invitations.service';

@ApiTags('staff-invitations')
@Controller('staff-invitations')
export class StaffInvitationsController {
  constructor(private readonly invitations: StaffInvitationsService) {}

  @Post()
  @ApiJoiBody(createStaffInvitationSchema)
  create(@CurrentActor() actor: Actor, @Body(joi(createStaffInvitationSchema)) body: CreateStaffInvitationInput) {
    return this.invitations.create(actor, body);
  }

  @Get()
  @ApiJoiQuery(listStaffInvitationsQuery)
  list(@CurrentActor() actor: Actor, @Query(joi(listStaffInvitationsQuery)) q: ListStaffInvitationsQuery) {
    return this.invitations.list(actor, q);
  }

  @Get(':id')
  get(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.invitations.get(actor, id);
  }

  @Post(':id/resend')
  resend(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.invitations.resend(actor, id);
  }

  @Post(':id/revoke')
  @HttpCode(HttpStatus.OK)
  revoke(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.invitations.revoke(actor, id);
  }

  /** Tokens are only ever accepted in request bodies, never in URLs (keeps them out of access logs). */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('inspect')
  @HttpCode(HttpStatus.OK)
  @ApiJoiBody(staffTokenBody)
  inspect(@Body(joi(staffTokenBody)) body: { token: string }, @Req() req: Request) {
    return this.invitations.inspect(body.token, req);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('accept')
  @HttpCode(HttpStatus.OK)
  @ApiJoiBody(acceptStaffInvitationSchema)
  accept(@Body(joi(acceptStaffInvitationSchema)) body: AcceptStaffInvitationInput, @Req() req: Request) {
    return this.invitations.accept(body, req);
  }
}
