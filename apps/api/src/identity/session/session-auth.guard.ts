import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import type { ActorMembership, Role } from '../../authorization/roles';
import { IS_PUBLIC } from '../../common/http/public.decorator';
import { AppConfigService } from '../../config/app-config.service';
import './session.types';

interface ActorRow {
  status: string;
  session_version: number;
  memberships: Array<{ organizationId: string; role: Role }> | null;
}

/**
 * Global guard: every route requires an authenticated session unless marked @Public(). The user's status, session
 * version and memberships are re-read on every request so disabling an account, resetting a password or changing a
 * role takes effect immediately for existing sessions.
 */
@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const { userId, sessionVersion, authenticatedAt } = req.session ?? {};
    if (!userId || sessionVersion === undefined || authenticatedAt === undefined) throw new UnauthorizedException();

    const absoluteTtlMs = this.config.get('SESSION_ABSOLUTE_TTL_SECONDS') * 1000;
    if (Date.now() - authenticatedAt > absoluteTtlMs) return this.reject(req);

    const rows: ActorRow[] = await this.dataSource.query(
      `SELECT u.status, u.session_version,
              json_agg(json_build_object('organizationId', m.organization_id, 'role', m.role))
                FILTER (WHERE m.id IS NOT NULL) AS memberships
         FROM users u
         LEFT JOIN organization_memberships m
                ON m.user_id = u.id AND m.status = 'ACTIVE'
               AND EXISTS (SELECT 1 FROM organizations o WHERE o.id = m.organization_id AND o.status = 'ACTIVE')
        WHERE u.id = $1
        GROUP BY u.id`,
      [userId],
    );
    const row = rows[0];
    if (!row || row.status !== 'ACTIVE' || row.session_version !== sessionVersion) return this.reject(req);

    req.actor = { userId, memberships: (row.memberships ?? []) as ActorMembership[] };
    return true;
  }

  private async reject(req: Request): Promise<never> {
    await new Promise<void>((resolve) => req.session.destroy(() => resolve()));
    throw new UnauthorizedException();
  }
}
