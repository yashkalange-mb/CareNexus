import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService, Decision, ResourceContext } from '../authorization/authorization.service';
import type { Action } from '../authorization/policies';
import type { Actor } from '../authorization/roles';
import { notFound } from '../common/http/app-exception';
import { PatientProfile } from './entities/patient-profile.entity';

export interface PatientContext extends ResourceContext {
  profile: PatientProfile;
}

/**
 * Loads everything a policy decision about a patient needs (organization, the patient's user, active care-team
 * members) and enforces it. Records of organizations the actor does not belong to are reported as not found so their
 * existence is not disclosed.
 */
@Injectable()
export class PatientAccessService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authz: AuthorizationService,
    private readonly audit: AuditService,
  ) {}

  async context(profileId: string, em: EntityManager = this.dataSource.manager): Promise<PatientContext | null> {
    const profile = await em.getRepository(PatientProfile).findOne({ where: { id: profileId } });
    if (!profile) return null;
    const careTeam: Array<{ member_user_id: string }> = await em.query(
      `SELECT member_user_id FROM care_team_assignments WHERE patient_profile_id = $1 AND ended_at IS NULL`,
      [profileId],
    );
    return {
      profile,
      organizationId: profile.organizationId,
      patientUserId: profile.userId ?? undefined,
      careTeamUserIds: careTeam.map((r) => r.member_user_id),
      resourceType: 'PatientProfile',
      resourceId: profile.id,
    };
  }

  /** Authorizes `action` on the patient; 404 for unknown or foreign-organization patients, 403 (audited) otherwise. */
  async authorize(
    actor: Actor,
    action: Action,
    profileId: string,
    em?: EntityManager,
  ): Promise<PatientContext & { decision: Decision }> {
    const ctx = await this.context(profileId, em);
    if (!ctx || !actor.memberships.some((m) => m.organizationId === ctx.organizationId)) {
      if (ctx) {
        await this.audit.recordSafely({
          action: 'authorization.denied',
          outcome: 'DENIED',
          actorUserId: actor.userId,
          organizationId: ctx.organizationId,
          resourceType: 'PatientProfile',
          resourceId: profileId,
          policyDecision: 'deny:not-a-member',
          metadata: { requestedAction: action },
        });
      }
      throw notFound('Patient');
    }
    const decision = await this.authz.authorize(actor, action, ctx);
    return { ...ctx, decision };
  }

  /** The actor's own patient profile in an organization, if any. */
  findOwnProfile(actor: Actor, organizationId: string): Promise<PatientProfile | null> {
    return this.dataSource.getRepository(PatientProfile).findOne({ where: { userId: actor.userId, organizationId } });
  }

  /** Organization of the actor's single PATIENT membership, or of the one requested. */
  patientOrganization(actor: Actor, requested?: string): string | undefined {
    const orgs = actor.memberships.filter((m) => m.role === 'PATIENT').map((m) => m.organizationId);
    if (requested) return orgs.includes(requested) ? requested : undefined;
    return orgs[0];
  }
}
