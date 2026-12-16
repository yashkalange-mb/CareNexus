import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import Joi from 'joi';
import { DataSource } from 'typeorm';
import { AuthorizationService } from '../authorization/authorization.service';
import type { Actor } from '../authorization/roles';
import { CurrentActor } from '../common/http/current-actor.decorator';
import { uuidParam } from '../common/validation/common.schemas';
import { joi } from '../common/validation/joi-validation.pipe';

export const staffQuery = Joi.object<{ role?: 'CLINICIAN' | 'COORDINATOR' }>({
  role: Joi.string().valid('CLINICIAN', 'COORDINATOR'),
});

@ApiTags('organizations')
@Controller('organizations')
export class OrganizationsController {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authz: AuthorizationService,
  ) {}

  /** Active staff of an organization (name and role only), e.g. to choose care-team members. */
  @Get(':id/staff')
  async staff(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Query(joi(staffQuery)) q: { role?: string },
  ) {
    await this.authz.authorize(actor, 'organization.staff.read', {
      organizationId: id,
      resourceType: 'Organization',
      resourceId: id,
    });
    const rows: Array<{ user_id: string; full_name: string; role: string }> = await this.dataSource.query(
      `SELECT m.user_id, u.full_name, m.role FROM organization_memberships m JOIN users u ON u.id = m.user_id
        WHERE m.organization_id = $1 AND m.status = 'ACTIVE' AND u.status = 'ACTIVE' AND m.role IN ('CLINICIAN','COORDINATOR')
          AND ($2::text IS NULL OR m.role = $2) ORDER BY u.full_name`,
      [id, q.role ?? null],
    );
    return rows.map((r) => ({ userId: r.user_id, fullName: r.full_name, role: r.role }));
  }
}
