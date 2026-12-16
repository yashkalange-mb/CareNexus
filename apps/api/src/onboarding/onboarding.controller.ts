import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import Joi from 'joi';
import type { Actor } from '../authorization/roles';
import { CurrentActor } from '../common/http/current-actor.decorator';
import { Public } from '../common/http/public.decorator';
import { ApiJoiBody, ApiJoiQuery } from '../common/validation/api-joi-body.decorator';
import { password, uuidParam } from '../common/validation/common.schemas';
import { joi } from '../common/validation/joi-validation.pipe';
import type { OnboardingDraft } from './entities/onboarding-case.entity';
import { InvitationsService } from './invitations.service';
import {
  AcceptInvitationInput,
  CreateInvitationInput,
  createInvitationSchema,
  draftUpdateSchema,
  ListInvitationsQuery,
  listInvitationsQuery,
  myOnboardingQuery,
  optionalNoteBody,
  QueueQuery,
  queueQuery,
  reasonBody,
  tokenBody,
} from './onboarding.schemas';
import { OnboardingService } from './onboarding.service';

const acceptSchema = Joi.object<AcceptInvitationInput>({
  token: Joi.string()
    .pattern(/^[A-Za-z0-9_-]{32,128}$/)
    .required(),
  password,
  acceptTerms: Joi.boolean(),
});

@ApiTags('invitations')
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Post()
  @ApiJoiBody(createInvitationSchema)
  create(@CurrentActor() actor: Actor, @Body(joi(createInvitationSchema)) body: CreateInvitationInput) {
    return this.invitations.create(actor, body);
  }

  @Get()
  @ApiJoiQuery(listInvitationsQuery)
  list(@CurrentActor() actor: Actor, @Query(joi(listInvitationsQuery)) q: ListInvitationsQuery) {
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
  @ApiJoiBody(tokenBody)
  inspect(@Body(joi(tokenBody)) body: { token: string }, @Req() req: Request) {
    return this.invitations.inspect(body.token, req);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('accept')
  @HttpCode(HttpStatus.OK)
  @ApiJoiBody(acceptSchema)
  accept(@Body(joi(acceptSchema)) body: AcceptInvitationInput, @Req() req: Request) {
    return this.invitations.accept(body, req);
  }
}

@ApiTags('onboarding')
@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  @Get('me')
  @ApiJoiQuery(myOnboardingQuery)
  mine(@CurrentActor() actor: Actor, @Query(joi(myOnboardingQuery)) q: { organizationId?: string }) {
    return this.onboarding.getMine(actor, q.organizationId);
  }

  @Patch('me')
  @ApiJoiBody(draftUpdateSchema)
  saveDraft(
    @CurrentActor() actor: Actor,
    @Query(joi(myOnboardingQuery)) q: { organizationId?: string },
    @Body(joi(draftUpdateSchema)) body: OnboardingDraft,
  ) {
    return this.onboarding.saveDraft(actor, q.organizationId, body);
  }

  @Post('me/submit')
  @HttpCode(HttpStatus.OK)
  submit(@CurrentActor() actor: Actor, @Query(joi(myOnboardingQuery)) q: { organizationId?: string }) {
    return this.onboarding.submit(actor, q.organizationId);
  }

  @Get('queue')
  @ApiJoiQuery(queueQuery)
  queue(@CurrentActor() actor: Actor, @Query(joi(queueQuery)) q: QueueQuery) {
    return this.onboarding.queue(actor, q);
  }

  @Get(':id')
  detail(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.onboarding.detail(actor, id);
  }

  @Post(':id/approve-review')
  @HttpCode(HttpStatus.OK)
  @ApiJoiBody(optionalNoteBody)
  approve(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(optionalNoteBody)) body: { note?: string },
  ) {
    return this.onboarding.review(actor, id, 'APPROVED', body.note || undefined);
  }

  @Post(':id/request-corrections')
  @HttpCode(HttpStatus.OK)
  @ApiJoiBody(reasonBody)
  corrections(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(reasonBody)) body: { reason: string },
  ) {
    return this.onboarding.review(actor, id, 'CORRECTIONS_REQUESTED', body.reason);
  }

  @Post(':id/reject-review')
  @HttpCode(HttpStatus.OK)
  @ApiJoiBody(reasonBody)
  reject(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(reasonBody)) body: { reason: string },
  ) {
    return this.onboarding.review(actor, id, 'REJECTED', body.reason);
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  activate(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.onboarding.activate(actor, id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiJoiBody(reasonBody)
  cancel(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(reasonBody)) body: { reason: string },
  ) {
    return this.onboarding.cancel(actor, id, body.reason);
  }
}
