import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { forbidden } from '../common/http/app-exception';
import { Action, POLICIES, Scope } from './policies';
import { Actor, Role } from './roles';

/** What a policy decision needs to know about the target resource. Loaded by the owning domain service. */
export interface ResourceContext {
  organizationId: string;
  /** The patient the resource is about (for `self` scope). */
  patientUserId?: string;
  /** Users with an active care-team assignment for that patient (for `careTeam` scope). */
  careTeamUserIds?: readonly string[];
  resourceType?: string;
  resourceId?: string;
}

export interface Decision {
  allowed: boolean;
  /** e.g. `CLINICIAN:careTeam` or `deny:no-matching-role`; recorded in audit events. */
  reason: string;
}

@Injectable()
export class AuthorizationService {
  constructor(private readonly audit: AuditService) {}

  /** Pure policy evaluation. */
  decide(actor: Actor, action: Action, resource: ResourceContext): Decision {
    const policy: Partial<Record<Role, Scope>> = POLICIES[action];
    const roles = actor.memberships.filter((m) => m.organizationId === resource.organizationId).map((m) => m.role);
    if (roles.length === 0) return { allowed: false, reason: 'deny:not-a-member' };
    for (const role of roles) {
      const scope = policy[role];
      if (!scope) continue;
      if (this.scopeSatisfied(scope, actor, resource)) return { allowed: true, reason: `${role}:${scope}` };
    }
    return { allowed: false, reason: 'deny:no-matching-role-or-relationship' };
  }

  /** Evaluates and throws 403 on denial, recording an `authorization.denied` audit event. */
  async authorize(actor: Actor, action: Action, resource: ResourceContext): Promise<Decision> {
    const decision = this.decide(actor, action, resource);
    if (!decision.allowed) {
      await this.audit.recordSafely({
        action: 'authorization.denied',
        outcome: 'DENIED',
        actorUserId: actor.userId,
        organizationId: resource.organizationId,
        resourceType: resource.resourceType,
        resourceId: resource.resourceId,
        policyDecision: decision.reason,
        metadata: { requestedAction: action },
      });
      throw forbidden();
    }
    return decision;
  }

  /** Organizations in which the actor holds a role permitted for `action` with the given scope. */
  organizationsFor(actor: Actor, action: Action, scopes: Scope[] = ['organization']): string[] {
    const policy: Partial<Record<Role, Scope>> = POLICIES[action];
    return [
      ...new Set(
        actor.memberships
          .filter((m) => {
            const scope = policy[m.role];
            return scope !== undefined && scopes.includes(scope);
          })
          .map((m) => m.organizationId),
      ),
    ];
  }

  /** Throws 403 (audited) unless the actor holds a role permitted for `action` with the given scopes somewhere. */
  async requireAnyOrganization(actor: Actor, action: Action, scopes: Scope[] = ['organization']): Promise<string[]> {
    const orgs = this.organizationsFor(actor, action, scopes);
    if (orgs.length === 0) {
      await this.audit.recordSafely({
        action: 'authorization.denied',
        outcome: 'DENIED',
        actorUserId: actor.userId,
        policyDecision: 'deny:no-organization-role',
        metadata: { requestedAction: action },
      });
      throw forbidden();
    }
    return orgs;
  }

  private scopeSatisfied(scope: Scope, actor: Actor, resource: ResourceContext): boolean {
    switch (scope) {
      case 'organization':
        return true;
      case 'self':
        return resource.patientUserId !== undefined && resource.patientUserId === actor.userId;
      case 'careTeam':
        return resource.careTeamUserIds?.includes(actor.userId) ?? false;
    }
  }
}
