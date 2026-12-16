import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import Joi from 'joi';
import { AuthorizationService } from '../authorization/authorization.service';
import type { Actor } from '../authorization/roles';
import { CurrentActor } from '../common/http/current-actor.decorator';
import { ApiJoiQuery } from '../common/validation/api-joi-body.decorator';
import { pageQueryKeys, uuid, uuidParam } from '../common/validation/common.schemas';
import { joi } from '../common/validation/joi-validation.pipe';
import { NotificationsService } from './notifications.service';

export const listQuery = Joi.object<{ page: number; pageSize: number; unread?: boolean }>({
  ...pageQueryKeys,
  unread: Joi.boolean(),
});
export const adminQuery = Joi.object<{ organizationId: string; page: number; pageSize: number }>({
  organizationId: uuid.required(),
  ...pageQueryKeys,
});

@ApiTags('notifications')
@Controller()
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly authz: AuthorizationService,
  ) {}

  @Get('notifications')
  @ApiJoiQuery(listQuery)
  list(@CurrentActor() actor: Actor, @Query(joi(listQuery)) q: { page: number; pageSize: number; unread?: boolean }) {
    return this.notifications.listMine(actor.userId, q.page, q.pageSize, q.unread);
  }

  @Post('notifications/read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  async readAll(@CurrentActor() actor: Actor): Promise<void> {
    await this.notifications.markAllRead(actor.userId);
  }

  @Get('notifications/:id')
  get(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.notifications.getMine(actor.userId, id);
  }

  @Post('notifications/:id/read')
  @HttpCode(HttpStatus.OK)
  read(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.notifications.markRead(actor.userId, id);
  }

  @Get('admin/notifications')
  @ApiJoiQuery(adminQuery)
  async deliveries(
    @CurrentActor() actor: Actor,
    @Query(joi(adminQuery)) q: { organizationId: string; page: number; pageSize: number },
  ) {
    await this.authz.authorize(actor, 'organization.notifications.read', {
      organizationId: q.organizationId,
      resourceType: 'Organization',
      resourceId: q.organizationId,
    });
    return this.notifications.deliveryStatus(q.organizationId, q.page, q.pageSize);
  }
}
