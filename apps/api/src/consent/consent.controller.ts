import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Actor } from '../authorization/roles';
import { CurrentActor } from '../common/http/current-actor.decorator';
import { ApiJoiBody, ApiJoiQuery } from '../common/validation/api-joi-body.decorator';
import { uuidParam } from '../common/validation/common.schemas';
import { joi } from '../common/validation/joi-validation.pipe';
import {
  CreateDocumentInput,
  createDocumentSchema,
  DecisionInput,
  decisionSchema,
  DraftVersionInput,
  draftVersionSchema,
  editDraftSchema,
  orgQuerySchema,
  requiredOrgQuerySchema,
  withdrawSchema,
} from './consent.schemas';
import { ConsentService } from './consent.service';

@ApiTags('consent')
@Controller()
export class ConsentController {
  constructor(private readonly consent: ConsentService) {}

  @Get('consent-documents')
  @ApiJoiQuery(requiredOrgQuerySchema)
  documents(@CurrentActor() actor: Actor, @Query(joi(requiredOrgQuerySchema)) q: { organizationId: string }) {
    return this.consent.listCurrentDocuments(actor, q.organizationId);
  }

  @Post('consent-decisions')
  @HttpCode(HttpStatus.CREATED)
  @ApiJoiBody(decisionSchema)
  decide(@CurrentActor() actor: Actor, @Body(joi(decisionSchema)) body: DecisionInput) {
    return this.consent.recordDecision(actor, body);
  }

  @Get('consent/me')
  @ApiJoiQuery(orgQuerySchema)
  mine(@CurrentActor() actor: Actor, @Query(joi(orgQuerySchema)) q: { organizationId?: string }) {
    return this.consent.mine(actor, q.organizationId);
  }

  @Get('consent-documents/:id/versions')
  versions(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.consent.versions(actor, id);
  }

  /** Withdraws the patient's acceptance of a document (id = consent document id). History is preserved. */
  @Post('consent/:documentId/withdraw')
  @HttpCode(HttpStatus.OK)
  @ApiJoiBody(withdrawSchema)
  withdraw(
    @CurrentActor() actor: Actor,
    @Param('documentId', joi(uuidParam)) documentId: string,
    @Body(joi(withdrawSchema)) body: { reason?: string },
  ) {
    return this.consent.withdraw(actor, documentId, body.reason);
  }

  @Get('patients/:id/consents')
  forPatient(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.consent.forPatient(actor, id);
  }
}

@ApiTags('admin')
@Controller('admin')
export class AdminConsentController {
  constructor(private readonly consent: ConsentService) {}

  @Get('consent-documents')
  @ApiJoiQuery(requiredOrgQuerySchema)
  list(@CurrentActor() actor: Actor, @Query(joi(requiredOrgQuerySchema)) q: { organizationId: string }) {
    return this.consent.adminList(actor, q.organizationId);
  }

  @Post('consent-documents')
  @ApiJoiBody(createDocumentSchema)
  create(@CurrentActor() actor: Actor, @Body(joi(createDocumentSchema)) body: CreateDocumentInput) {
    return this.consent.createDocument(actor, body);
  }

  @Post('consent-documents/:id/versions')
  @ApiJoiBody(draftVersionSchema)
  draft(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(draftVersionSchema)) body: DraftVersionInput,
  ) {
    return this.consent.createDraft(actor, id, body);
  }

  @Patch('consent-versions/:id')
  @ApiJoiBody(editDraftSchema)
  edit(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(editDraftSchema)) body: Partial<DraftVersionInput>,
  ) {
    return this.consent.editDraft(actor, id, body);
  }

  @Post('consent-versions/:id/publish')
  @HttpCode(HttpStatus.OK)
  publish(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.consent.publish(actor, id);
  }
}
