import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuditEvent } from '../audit/entities/audit-event.entity';
import { AuthorizationService } from '../authorization/authorization.service';
import type { Actor, Role } from '../authorization/roles';
import { forbidden, notFound } from '../common/http/app-exception';
import type { Page } from '../common/validation/common.schemas';
import { User, UserStatus } from '../identity/entities/user.entity';
import { SessionService } from '../identity/session/session.service';
import { Organization } from '../organizations/entities/organization.entity';
import { OrganizationMembership } from '../organizations/entities/organization-membership.entity';
import type { AuditQuery, GrantMembershipInput, ListUsersQuery, UpdateUserStatusInput } from './admin.schemas';

export interface AdminUserView {
  id: string;
  fullName: string;
  email: string;
  status: UserStatus;
  emailVerified: boolean;
  lastLoginAt: string | null;
  memberships: Array<{ id: string; role: Role }>;
}

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  status: string;
  memberCounts: Partial<Record<Role, number>>;
}

@Injectable()
export class AdminService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authz: AuthorizationService,
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
  ) {}

  async listOrganizations(actor: Actor): Promise<OrganizationSummary[]> {
    const orgIds = await this.authz.requireAnyOrganization(actor, 'organization.users.read');
    const orgs = await this.dataSource
      .getRepository(Organization)
      .createQueryBuilder('o')
      .whereInIds(orgIds)
      .orderBy('o.name')
      .getMany();
    const counts: Array<{ organization_id: string; role: Role; count: number }> = await this.dataSource.query(
      `SELECT organization_id, role, count(*)::int AS count FROM organization_memberships
        WHERE status = 'ACTIVE' AND organization_id = ANY($1) GROUP BY organization_id, role`,
      [orgIds],
    );
    return orgs.map((o) => ({
      id: o.id,
      name: o.name,
      slug: o.slug,
      status: o.status,
      memberCounts: Object.fromEntries(counts.filter((c) => c.organization_id === o.id).map((c) => [c.role, c.count])),
    }));
  }

  async listUsers(actor: Actor, q: ListUsersQuery): Promise<Page<AdminUserView>> {
    await this.authz.authorize(actor, 'organization.users.read', {
      organizationId: q.organizationId,
      resourceType: 'Organization',
      resourceId: q.organizationId,
    });
    const qb = this.dataSource
      .getRepository(User)
      .createQueryBuilder('u')
      .where(
        `EXISTS (SELECT 1 FROM organization_memberships m WHERE m.user_id = u.id AND m.organization_id = :org AND m.status = 'ACTIVE'
                 ${q.role ? 'AND m.role = :role' : ''})`,
        { org: q.organizationId, role: q.role },
      );
    if (q.status) qb.andWhere('u.status = :status', { status: q.status });
    if (q.search)
      qb.andWhere('(u.full_name ILIKE :s OR u.email ILIKE :s)', { s: `%${q.search.replace(/[%_\\]/g, '\\$&')}%` });
    const [users, total] = await qb
      .orderBy('u.fullName', 'ASC')
      .skip((q.page - 1) * q.pageSize)
      .take(q.pageSize)
      .getManyAndCount();
    const memberships = users.length
      ? await this.dataSource.getRepository(OrganizationMembership).find({
          where: users.map((u) => ({ userId: u.id, organizationId: q.organizationId, status: 'ACTIVE' as const })),
        })
      : [];
    return {
      items: users.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        status: u.status,
        emailVerified: u.emailVerifiedAt !== null,
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
        memberships: memberships.filter((m) => m.userId === u.id).map((m) => ({ id: m.id, role: m.role })),
      })),
      page: q.page,
      pageSize: q.pageSize,
      total,
    };
  }

  async updateUserStatus(actor: Actor, userId: string, input: UpdateUserStatusInput): Promise<{ status: UserStatus }> {
    await this.authz.authorize(actor, 'organization.users.manage', {
      organizationId: input.organizationId,
      resourceType: 'User',
      resourceId: userId,
    });
    if (userId === actor.userId) {
      await this.auditDenied(actor, input.organizationId, 'user.status_changed', userId, 'deny:self');
      throw forbidden('You cannot change the status of your own account');
    }
    await this.requireMember(userId, input.organizationId);
    const status = await this.dataSource.transaction(async (em) => {
      const user = await em.getRepository(User).findOne({ where: { id: userId }, lock: { mode: 'pessimistic_write' } });
      if (!user) throw notFound('User');
      const next: UserStatus =
        input.status === 'DISABLED' ? 'DISABLED' : user.emailVerifiedAt ? 'ACTIVE' : 'PENDING_VERIFICATION';
      await em.query(
        `UPDATE users SET status = $2, session_version = session_version + 1, updated_at = now() WHERE id = $1`,
        [userId, next],
      );
      await this.audit.record(
        {
          action: 'user.status_changed',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: input.organizationId,
          resourceType: 'User',
          resourceId: userId,
          metadata: { from: user.status, to: next },
        },
        em,
      );
      return next;
    });
    await this.sessions.purgeAllForUser(userId);
    return { status };
  }

  async grantMembership(
    actor: Actor,
    organizationId: string,
    input: GrantMembershipInput,
  ): Promise<{ id: string; role: Role }> {
    await this.authz.authorize(actor, 'organization.memberships.manage', {
      organizationId,
      resourceType: 'Organization',
      resourceId: organizationId,
    });
    const user = await this.dataSource.getRepository(User).findOne({ where: { email: input.email } });
    if (!user || user.status !== 'ACTIVE') throw notFound('Active account');
    if (user.id === actor.userId) {
      await this.auditDenied(actor, organizationId, 'membership.granted', user.id, 'deny:self');
      throw forbidden('You cannot change your own roles');
    }
    const membership = await this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(OrganizationMembership);
      const existing = await repo.findOne({
        where: { userId: user.id, organizationId, role: input.role, status: 'ACTIVE' },
      });
      if (existing) return existing;
      const created = await repo.save(
        repo.create({ userId: user.id, organizationId, role: input.role, grantedByUserId: actor.userId }),
      );
      // Role changes rotate the target's sessions so new privileges apply only after a fresh login.
      await em.query(`UPDATE users SET session_version = session_version + 1 WHERE id = $1`, [user.id]);
      await this.audit.record(
        {
          action: 'membership.granted',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId,
          resourceType: 'User',
          resourceId: user.id,
          metadata: { role: input.role, membershipId: created.id },
        },
        em,
      );
      return created;
    });
    await this.sessions.purgeAllForUser(user.id);
    return { id: membership.id, role: membership.role };
  }

  async revokeMembership(actor: Actor, membershipId: string): Promise<void> {
    const membership = await this.dataSource
      .getRepository(OrganizationMembership)
      .findOne({ where: { id: membershipId, status: 'ACTIVE' } });
    // Unknown memberships and memberships of other organizations are indistinguishable.
    if (
      !membership ||
      this.authz.organizationsFor(actor, 'organization.memberships.manage').indexOf(membership.organizationId) < 0
    ) {
      if (membership)
        await this.auditDenied(
          actor,
          membership.organizationId,
          'membership.revoked',
          membership.userId,
          'deny:not-admin-of-organization',
        );
      throw notFound('Membership');
    }
    if (membership.userId === actor.userId) {
      await this.auditDenied(actor, membership.organizationId, 'membership.revoked', actor.userId, 'deny:self');
      throw forbidden('You cannot change your own roles');
    }
    await this.dataSource.transaction(async (em) => {
      await em
        .getRepository(OrganizationMembership)
        .update({ id: membership.id }, { status: 'REVOKED', revokedAt: new Date(), revokedByUserId: actor.userId });
      await em.query(`UPDATE users SET session_version = session_version + 1 WHERE id = $1`, [membership.userId]);
      await this.audit.record(
        {
          action: 'membership.revoked',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: membership.organizationId,
          resourceType: 'User',
          resourceId: membership.userId,
          metadata: { role: membership.role, membershipId: membership.id },
        },
        em,
      );
    });
    await this.sessions.purgeAllForUser(membership.userId);
  }

  async listAuditEvents(actor: Actor, q: AuditQuery): Promise<Page<AuditEvent>> {
    await this.authz.authorize(actor, 'organization.audit.read', {
      organizationId: q.organizationId,
      resourceType: 'Organization',
      resourceId: q.organizationId,
    });
    // Organization events, plus organization-less security events (e.g. logins) of that organization's members.
    const qb = this.dataSource
      .getRepository(AuditEvent)
      .createQueryBuilder('e')
      .where(
        `(e.organization_id = :org OR (e.organization_id IS NULL AND e.actor_user_id IN
           (SELECT user_id FROM organization_memberships WHERE organization_id = :org)))`,
        { org: q.organizationId },
      );
    if (q.action) qb.andWhere('e.action = :action', { action: q.action });
    if (q.outcome) qb.andWhere('e.outcome = :outcome', { outcome: q.outcome });
    if (q.from) qb.andWhere('e.occurred_at >= :from', { from: q.from });
    if (q.to) qb.andWhere('e.occurred_at <= :to', { to: q.to });
    const [items, total] = await qb
      .orderBy('e.occurredAt', 'DESC')
      .skip((q.page - 1) * q.pageSize)
      .take(q.pageSize)
      .getManyAndCount();
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  private async requireMember(userId: string, organizationId: string): Promise<void> {
    const count = await this.dataSource
      .getRepository(OrganizationMembership)
      .count({ where: { userId, organizationId, status: 'ACTIVE' } });
    if (count === 0) throw notFound('User');
  }

  private auditDenied(actor: Actor, organizationId: string, action: string, targetUserId: string, reason: string) {
    return this.audit.recordSafely({
      action,
      outcome: 'DENIED',
      actorUserId: actor.userId,
      organizationId,
      resourceType: 'User',
      resourceId: targetUserId,
      policyDecision: reason,
    });
  }
}
