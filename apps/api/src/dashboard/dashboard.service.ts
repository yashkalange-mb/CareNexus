import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthorizationService } from '../authorization/authorization.service';
import type { Actor } from '../authorization/roles';
import { MedplumHealthProbe } from '../medplum/medplum-health.probe';
import { QUEUE_FILTERS } from '../onboarding/onboarding-state-machine';

const COORDINATOR_ACTIONS = [
  'invitation.created',
  'invitation.accepted',
  'invitation.resent',
  'onboarding.transitioned',
  'onboarding.identity_reviewed',
  'onboarding.activated',
  'careTeam.assigned',
  'careTeam.ended',
  'consent.decision_recorded',
  'consent.withdrawn',
];
const CLINICIAN_ACTIONS = [
  'careTeam.assigned',
  'careTeam.ended',
  'carePlan.created',
  'carePlan.updated',
  'carePlan.status_changed',
  'goal.created',
  'goal.updated',
  'task.created',
  'task.updated',
  'task.completed',
  'consent.withdrawn',
];

type Row = Record<string, unknown>;
const toCounts = (rows: Row[], key: string) =>
  Object.fromEntries(rows.map((r) => [r[key] as string, r.count as number]));

/**
 * Operational summaries computed with SQL over local tables only (assignments, status projections, onboarding,
 * invitations, outbox, notifications). No FHIR calls and no fabricated metrics.
 */
@Injectable()
export class DashboardService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authz: AuthorizationService,
    private readonly fhir: MedplumHealthProbe,
  ) {}

  async clinician(actor: Actor, organizationId: string) {
    await this.authz.authorize(actor, 'clinical.dashboard.read', {
      organizationId,
      resourceType: 'Organization',
      resourceId: organizationId,
    });
    const params = [organizationId, actor.userId];
    const assigned = `SELECT a.patient_profile_id FROM care_team_assignments a WHERE a.organization_id = $1 AND a.member_user_id = $2 AND a.ended_at IS NULL`;
    const [[patients], plans, tasks, [withoutPlan]] = await Promise.all([
      this.dataSource.query(`SELECT count(*)::int AS count FROM (${assigned}) x`, params),
      this.dataSource.query(
        `SELECT r.status, count(*)::int AS count FROM care_plan_records r WHERE r.patient_profile_id IN (${assigned}) AND r.fhir_id IS NOT NULL GROUP BY r.status`,
        params,
      ),
      this.dataSource.query(
        `SELECT i.task_owner AS owner, count(*)::int AS count FROM care_plan_items i JOIN care_plan_records r ON r.id = i.care_plan_id
          WHERE r.patient_profile_id IN (${assigned}) AND r.status = 'ACTIVE' AND i.kind = 'TASK' AND i.status IN ('REQUESTED','IN_PROGRESS')
          GROUP BY i.task_owner`,
        params,
      ),
      this.dataSource.query(
        `SELECT count(*)::int AS count FROM patient_profiles p WHERE p.id IN (${assigned}) AND p.status = 'ACTIVE'
            AND NOT EXISTS (SELECT 1 FROM care_plan_records r WHERE r.patient_profile_id = p.id AND r.status IN ('ACTIVE','ON_HOLD','DRAFT'))`,
        params,
      ),
    ]);
    const openTasks = toCounts(tasks, 'owner');
    return {
      assignedPatients: patients.count as number,
      carePlansByStatus: toCounts(plans, 'status'),
      openTasks: { patient: openTasks.PATIENT ?? 0, careTeam: openTasks.CARE_TEAM ?? 0 },
      activePatientsWithoutPlan: withoutPlan.count as number,
    };
  }

  async coordinator(actor: Actor, organizationId: string) {
    await this.authz.authorize(actor, 'coordination.dashboard.read', {
      organizationId,
      resourceType: 'Organization',
      resourceId: organizationId,
    });
    const [statusRows, [failedInvites], [pendingInvites], [unassigned]] = await Promise.all([
      this.dataSource.query(
        `SELECT status, count(*)::int AS count FROM onboarding_cases WHERE organization_id = $1 GROUP BY status`,
        [organizationId],
      ),
      this.dataSource.query(
        `SELECT count(*)::int AS count FROM patient_invitations WHERE organization_id = $1 AND delivery_status = 'FAILED' AND accepted_at IS NULL AND revoked_at IS NULL AND superseded_at IS NULL`,
        [organizationId],
      ),
      this.dataSource.query(
        `SELECT count(*)::int AS count FROM patient_invitations WHERE organization_id = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND superseded_at IS NULL AND expires_at > now()`,
        [organizationId],
      ),
      this.dataSource.query(
        `SELECT count(*)::int AS count FROM patient_profiles p WHERE p.organization_id = $1 AND p.status = 'ACTIVE'
            AND NOT EXISTS (SELECT 1 FROM care_team_assignments a WHERE a.patient_profile_id = p.id AND a.ended_at IS NULL)`,
        [organizationId],
      ),
    ]);
    const byStatus = toCounts(statusRows, 'status');
    const queue = Object.fromEntries(
      Object.entries(QUEUE_FILTERS).map(([filter, statuses]) => [
        filter,
        (statuses as readonly string[]).reduce((n, s) => n + ((byStatus[s] as number) ?? 0), 0),
      ]),
    );
    return {
      onboardingQueue: queue,
      pendingInvitations: pendingInvites.count as number,
      failedInvitationDeliveries: failedInvites.count as number,
      activePatientsWithoutCareTeam: unassigned.count as number,
    };
  }

  async admin(actor: Actor, organizationId: string) {
    await this.authz.authorize(actor, 'organization.dashboard.read', {
      organizationId,
      resourceType: 'Organization',
      resourceId: organizationId,
    });
    const [members, users, [outboxFailed], [deliveryFailed], [denied], [pendingInvites], fhir] = await Promise.all([
      this.dataSource.query(
        `SELECT role, count(*)::int AS count FROM organization_memberships WHERE organization_id = $1 AND status = 'ACTIVE' GROUP BY role`,
        [organizationId],
      ),
      this.dataSource.query(
        `SELECT u.status, count(DISTINCT u.id)::int AS count FROM users u JOIN organization_memberships m ON m.user_id = u.id
          WHERE m.organization_id = $1 AND m.status = 'ACTIVE' GROUP BY u.status`,
        [organizationId],
      ),
      this.dataSource.query(
        `SELECT count(*)::int AS count FROM outbox_events WHERE organization_id = $1 AND status = 'FAILED'`,
        [organizationId],
      ),
      this.dataSource.query(
        `SELECT count(*)::int AS count FROM notification_delivery_attempts WHERE organization_id = $1 AND status = 'FAILED' AND attempted_at > now() - interval '7 days'`,
        [organizationId],
      ),
      this.dataSource.query(
        `SELECT count(*)::int AS count FROM audit_events WHERE organization_id = $1 AND outcome = 'DENIED' AND occurred_at > now() - interval '7 days'`,
        [organizationId],
      ),
      this.dataSource.query(
        `SELECT count(*)::int AS count FROM patient_invitations WHERE organization_id = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND superseded_at IS NULL AND expires_at > now()`,
        [organizationId],
      ),
      this.fhir.check(),
    ]);
    return {
      membersByRole: toCounts(members, 'role'),
      usersByStatus: toCounts(users, 'status'),
      pendingInvitations: pendingInvites.count as number,
      failedOutboxEvents: outboxFailed.count as number,
      failedEmailDeliveries7d: deliveryFailed.count as number,
      deniedRequests7d: denied.count as number,
      fhir,
    };
  }

  /** Coordinators: coordination events in the organization. Clinicians: events about their assigned patients. */
  async activity(actor: Actor, organizationId: string, page: number, pageSize: number) {
    const decision = await this.authz.authorize(actor, 'activity.read', {
      organizationId,
      resourceType: 'Organization',
      resourceId: organizationId,
    });
    const asCoordinator = decision.reason.startsWith('COORDINATOR:');
    const actions = asCoordinator ? COORDINATOR_ACTIONS : CLINICIAN_ACTIONS;
    const patientRef = `COALESCE(e.metadata->>'patientProfileId', CASE WHEN e.resource_type = 'PatientProfile' THEN e.resource_id END,
        (SELECT c.patient_profile_id::text FROM onboarding_cases c WHERE c.id::text = e.resource_id))`;
    const scope = asCoordinator
      ? 'TRUE'
      : `${patientRef} IN (SELECT a.patient_profile_id::text FROM care_team_assignments a WHERE a.member_user_id = $3 AND a.ended_at IS NULL)`;
    const params: unknown[] = [organizationId, actions];
    if (!asCoordinator) params.push(actor.userId);
    const where = `e.organization_id = $1 AND e.action = ANY($2) AND e.outcome = 'SUCCESS' AND ${scope}`;
    const [{ total }] = await this.dataSource.query(
      `SELECT count(*)::int AS total FROM audit_events e WHERE ${where}`,
      params,
    );
    const rows: Row[] = await this.dataSource.query(
      `SELECT e.id, e.occurred_at, e.action, e.metadata, ${patientRef} AS patient_id,
              (SELECT p.display_name FROM patient_profiles p WHERE p.id::text = ${patientRef}) AS patient_name,
              (SELECT u.full_name FROM users u WHERE u.id = e.actor_user_id) AS actor_name
         FROM audit_events e WHERE ${where} ORDER BY e.occurred_at DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
      params,
    );
    return {
      items: rows.map((r) => ({
        id: r.id as string,
        occurredAt: (r.occurred_at as Date).toISOString(),
        action: r.action as string,
        detail: (r.metadata as Record<string, unknown>).to ?? (r.metadata as Record<string, unknown>).decision ?? null,
        patientProfileId: (r.patient_id as string | null) ?? null,
        patientName: (r.patient_name as string | null) ?? null,
        actorName: (r.actor_name as string | null) ?? 'System',
      })),
      total,
      page,
      pageSize,
    };
  }
}
