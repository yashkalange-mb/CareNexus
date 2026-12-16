import { Body, Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import Joi from 'joi';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import type { Actor } from '../authorization/roles';
import { CurrentActor } from '../common/http/current-actor.decorator';
import { uuid, uuidParam } from '../common/validation/common.schemas';
import { joi } from '../common/validation/joi-validation.pipe';
import { MedplumHealthProbe } from '../medplum/medplum-health.probe';
import { OutboxService } from '../outbox/outbox.service';

const orgQuery = Joi.object<{ organizationId: string }>({ organizationId: uuid.required() });

/** Technical integration diagnostics for administrators: states, counts and error classes — never payloads or PHI. */
@ApiTags('admin')
@Controller('admin/integrations')
export class AdminIntegrationsController {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authz: AuthorizationService,
    private readonly audit: AuditService,
    private readonly fhir: MedplumHealthProbe,
    private readonly outbox: OutboxService,
  ) {}

  @Get('health')
  async health(@CurrentActor() actor: Actor, @Query(joi(orgQuery)) q: { organizationId: string }) {
    await this.authz.authorize(actor, 'organization.integrations.read', {
      organizationId: q.organizationId,
      resourceType: 'Organization',
      resourceId: q.organizationId,
    });
    const [fhir, outboxCounts, failedEvents, recentFailures, syncCounts] = await Promise.all([
      this.fhir.check(),
      this.dataSource.query(
        `SELECT type, status, count(*)::int AS count FROM outbox_events WHERE organization_id = $1 GROUP BY type, status ORDER BY type, status`,
        [q.organizationId],
      ),
      this.dataSource.query(
        `SELECT id, type, aggregate_type AS "aggregateType", attempts, last_error_class AS "lastErrorClass", updated_at AS "updatedAt"
           FROM outbox_events WHERE organization_id = $1 AND status = 'FAILED' ORDER BY updated_at DESC LIMIT 20`,
        [q.organizationId],
      ),
      this.dataSource.query(
        `SELECT operation, resource_type AS "resourceType", error_class AS "errorClass", http_status AS "httpStatus", created_at AS "createdAt"
           FROM integration_operations WHERE organization_id = $1 AND outcome = 'FAILURE' ORDER BY created_at DESC LIMIT 20`,
        [q.organizationId],
      ),
      this.dataSource.query(
        `SELECT resource_type AS "resourceType", sync_status AS "syncStatus", count(*)::int AS count
           FROM fhir_resource_links WHERE organization_id = $1 GROUP BY resource_type, sync_status`,
        [q.organizationId],
      ),
    ]);
    return {
      fhir,
      outbox: { counts: outboxCounts, failed: failedEvents },
      recentFailedOperations: recentFailures,
      resourceLinks: syncCounts,
    };
  }

  @Post('outbox/:id/retry')
  @HttpCode(HttpStatus.ACCEPTED)
  async retry(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(orgQuery)) body: { organizationId: string },
  ) {
    await this.authz.authorize(actor, 'organization.integrations.read', {
      organizationId: body.organizationId,
      resourceType: 'OutboxEvent',
      resourceId: id,
    });
    if (!(await this.outbox.retry(id, [body.organizationId]))) throw new NotFoundException();
    await this.audit.record({
      action: 'integration.outbox_retry',
      outcome: 'SUCCESS',
      actorUserId: actor.userId,
      organizationId: body.organizationId,
      resourceType: 'OutboxEvent',
      resourceId: id,
    });
    return { status: 'PENDING' };
  }
}
