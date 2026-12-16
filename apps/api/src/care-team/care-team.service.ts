import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import type { Actor } from '../authorization/roles';
import { AppException, conflict, notFound } from '../common/http/app-exception';
import { ErrorCode } from '../common/http/error-codes';
import { OutboxService } from '../outbox/outbox.service';
import { PatientAccessService } from '../patients/patient-access.service';
import type { AssignInput } from './care-team.schemas';
import { CareTeamAssignment, CareTeamResponsibility } from './entities/care-team-assignment.entity';

export const FHIR_CARE_TEAM_SYNC = 'fhir.careteam.sync';

export interface CareTeamMemberView {
  assignmentId: string;
  userId: string;
  fullName: string;
  memberRole: 'CLINICIAN' | 'COORDINATOR';
  responsibility: CareTeamResponsibility;
  startedAt: string;
  endedAt: string | null;
  assignmentReason: string;
  endReason: string | null;
}

export interface AssignedPatientView {
  patientProfileId: string;
  organizationId: string;
  displayName: string;
  status: string;
  onboardingStatus: string | null;
  responsibility: CareTeamResponsibility;
  since: string;
}

const REQUIRED_ROLE: Record<CareTeamResponsibility, 'CLINICIAN' | 'COORDINATOR'> = {
  PRIMARY_CLINICIAN: 'CLINICIAN',
  CLINICIAN: 'CLINICIAN',
  CARE_COORDINATOR: 'COORDINATOR',
};

@Injectable()
export class CareTeamService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async list(
    actor: Actor,
    patientProfileId: string,
    includeHistory = true,
  ): Promise<{ active: CareTeamMemberView[]; history: CareTeamMemberView[] }> {
    const ctx = await this.access.authorize(actor, 'careTeam.read', patientProfileId);
    const rows = await this.members(patientProfileId);
    // Patients see their current team; assignment reasons and history are staff information.
    const isSelf = ctx.decision.reason.startsWith('PATIENT:');
    const active = rows
      .filter((r) => !r.endedAt)
      .map((r) => (isSelf ? { ...r, assignmentReason: '', endReason: null } : r));
    return { active, history: includeHistory && !isSelf ? rows.filter((r) => r.endedAt) : [] };
  }

  async assign(actor: Actor, patientProfileId: string, input: AssignInput): Promise<CareTeamMemberView> {
    const ctx = await this.access.authorize(actor, 'careTeam.manage', patientProfileId);
    if (ctx.profile.status === 'INACTIVE') throw conflict('Inactive patients cannot be assigned a care team');
    const role = REQUIRED_ROLE[input.responsibility];
    const [{ ok }] = await this.dataSource.query(
      `SELECT EXISTS (SELECT 1 FROM organization_memberships m JOIN users u ON u.id = m.user_id
                       WHERE m.user_id = $1 AND m.organization_id = $2 AND m.role = $3 AND m.status = 'ACTIVE' AND u.status = 'ACTIVE') AS ok`,
      [input.memberUserId, ctx.organizationId, role],
    );
    if (!ok) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.VALIDATION_FAILED,
        `The selected user is not an active ${role.toLowerCase()} of this organization`,
        [{ path: 'memberUserId', issue: 'membership.invalid' }],
      );
    }
    const id = await this.dataSource.transaction(async (em) => {
      const existing = await em
        .getRepository(CareTeamAssignment)
        .findOne({ where: { patientProfileId, memberUserId: input.memberUserId, endedAt: IsNull() } });
      if (existing) throw conflict('This person is already on the care team');
      const saved = await em.getRepository(CareTeamAssignment).save(
        em.getRepository(CareTeamAssignment).create({
          organizationId: ctx.organizationId,
          patientProfileId,
          memberUserId: input.memberUserId,
          memberRole: role,
          responsibility: input.responsibility,
          assignedByUserId: actor.userId,
          assignmentReason: input.reason,
        }),
      );
      await this.audit.record(
        {
          action: 'careTeam.assigned',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: ctx.organizationId,
          resourceType: 'PatientProfile',
          resourceId: patientProfileId,
          metadata: { assignmentId: saved.id, memberUserId: input.memberUserId, responsibility: input.responsibility },
        },
        em,
      );
      await this.queueSync(em, patientProfileId, ctx.organizationId);
      return saved.id;
    });
    return (await this.members(patientProfileId)).find((m) => m.assignmentId === id)!;
  }

  async end(actor: Actor, patientProfileId: string, assignmentId: string, reason: string): Promise<void> {
    const ctx = await this.access.authorize(actor, 'careTeam.manage', patientProfileId);
    await this.dataSource.transaction(async (em) => {
      const [, affected] = await em.query(
        `UPDATE care_team_assignments SET ended_at = now(), ended_by_user_id = $3, end_reason = $4, updated_at = now()
          WHERE id = $1 AND patient_profile_id = $2 AND ended_at IS NULL`,
        [assignmentId, patientProfileId, actor.userId, reason],
      );
      if (affected !== 1) throw notFound('Active assignment');
      await this.audit.record(
        {
          action: 'careTeam.ended',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: ctx.organizationId,
          resourceType: 'PatientProfile',
          resourceId: patientProfileId,
          metadata: { assignmentId },
        },
        em,
      );
      await this.queueSync(em, patientProfileId, ctx.organizationId);
    });
  }

  /** Patients actively assigned to the caller (any organization they belong to). */
  async myPatients(actor: Actor): Promise<AssignedPatientView[]> {
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT p.id, p.organization_id, p.display_name, p.status, c.status AS onboarding_status, a.responsibility, a.started_at
         FROM care_team_assignments a
         JOIN patient_profiles p ON p.id = a.patient_profile_id
         LEFT JOIN onboarding_cases c ON c.patient_profile_id = p.id
        WHERE a.member_user_id = $1 AND a.ended_at IS NULL
          AND EXISTS (SELECT 1 FROM organization_memberships m WHERE m.user_id = $1 AND m.organization_id = p.organization_id AND m.status = 'ACTIVE')
        ORDER BY p.display_name`,
      [actor.userId],
    );
    return rows.map((r) => ({
      patientProfileId: r.id as string,
      organizationId: r.organization_id as string,
      displayName: r.display_name as string,
      status: r.status as string,
      onboardingStatus: (r.onboarding_status as string | null) ?? null,
      responsibility: r.responsibility as CareTeamResponsibility,
      since: (r.started_at as Date).toISOString(),
    }));
  }

  async members(patientProfileId: string): Promise<CareTeamMemberView[]> {
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT a.*, u.full_name FROM care_team_assignments a JOIN users u ON u.id = a.member_user_id
        WHERE a.patient_profile_id = $1 ORDER BY a.ended_at NULLS FIRST, a.started_at DESC`,
      [patientProfileId],
    );
    return rows.map((r) => ({
      assignmentId: r.id as string,
      userId: r.member_user_id as string,
      fullName: r.full_name as string,
      memberRole: r.member_role as 'CLINICIAN' | 'COORDINATOR',
      responsibility: r.responsibility as CareTeamResponsibility,
      startedAt: (r.started_at as Date).toISOString(),
      endedAt: r.ended_at ? (r.ended_at as Date).toISOString() : null,
      assignmentReason: r.assignment_reason as string,
      endReason: (r.end_reason as string | null) ?? null,
    }));
  }

  private queueSync(em: EntityManager, patientProfileId: string, organizationId: string) {
    return this.outbox.enqueue(em, {
      type: FHIR_CARE_TEAM_SYNC,
      aggregateType: 'PatientProfile',
      aggregateId: patientProfileId,
      organizationId,
    });
  }
}
