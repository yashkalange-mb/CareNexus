import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Actor } from '../authorization/roles';
import { CurrentActor } from '../common/http/current-actor.decorator';
import { ApiJoiBody, ApiJoiQuery } from '../common/validation/api-joi-body.decorator';
import { uuidParam } from '../common/validation/common.schemas';
import { joi } from '../common/validation/joi-validation.pipe';
import {
  AuditQuery,
  auditQuery,
  GrantMembershipInput,
  grantMembershipSchema,
  ListUsersQuery,
  listUsersQuery,
  UpdateUserStatusInput,
  updateUserStatusSchema,
} from './admin.schemas';
import { AdminService } from './admin.service';

@ApiTags('admin')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('organizations')
  organizations(@CurrentActor() actor: Actor) {
    return this.admin.listOrganizations(actor);
  }

  @Get('users')
  @ApiJoiQuery(listUsersQuery)
  users(@CurrentActor() actor: Actor, @Query(joi(listUsersQuery)) q: ListUsersQuery) {
    return this.admin.listUsers(actor, q);
  }

  @Patch('users/:id/status')
  @ApiJoiBody(updateUserStatusSchema)
  updateStatus(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(updateUserStatusSchema)) body: UpdateUserStatusInput,
  ) {
    return this.admin.updateUserStatus(actor, id, body);
  }

  @Post('organizations/:organizationId/memberships')
  @ApiJoiBody(grantMembershipSchema)
  grant(
    @CurrentActor() actor: Actor,
    @Param('organizationId', joi(uuidParam)) organizationId: string,
    @Body(joi(grantMembershipSchema)) body: GrantMembershipInput,
  ) {
    return this.admin.grantMembership(actor, organizationId, body);
  }

  @Delete('memberships/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revoke(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string): Promise<void> {
    await this.admin.revokeMembership(actor, id);
  }

  @Get('audit-events')
  @ApiJoiQuery(auditQuery)
  auditEvents(@CurrentActor() actor: Actor, @Query(joi(auditQuery)) q: AuditQuery) {
    return this.admin.listAuditEvents(actor, q);
  }
}
