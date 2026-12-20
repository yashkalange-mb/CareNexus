import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { CarePlan, Goal, Task } from '@medplum/fhirtypes';
import { DataSource, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import type { Actor } from '../authorization/roles';
import { conflict, forbidden, invalidTransition, notFound } from '../common/http/app-exception';
import { ConsentPolicyService } from '../consent/consent-policy.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { Page } from '../common/validation/common.schemas';
import { User } from '../identity/entities/user.entity';
import { FhirResourceLink } from '../medplum/entities/fhir-resource-link.entity';
import { IntegrationDisabledError } from '../medplum/fhir-errors';
import { MedplumGateway } from '../medplum/medplum.gateway';
import { FhirCarePlanService, reference } from '../medplum/resources/fhir-care-plan.service';
import { FhirCareTeamService } from '../medplum/resources/fhir-care-team.service';
import { PatientAccessService, PatientContext } from '../patients/patient-access.service';
import type { Decision } from '../authorization/authorization.service';
import {
  CARE_PLAN_FHIR,
  CARE_PLAN_FROM_FHIR,
  CarePlanStatus,
  canTransitionGoal,
  canTransitionPlan,
  canTransitionTask,
  GOAL_FHIR,
  GOAL_FROM_FHIR,
  GoalStatus,
  isPlanClosed,
  TASK_FHIR,
  TASK_FROM_FHIR,
  TaskOwner,
  TaskStatus,
} from './care-plan-status';
import type {
  AddGoalInput,
  AddTaskInput,
  CreatePlanInput,
  ListPlansQuery,
  UpdateGoalInput,
  UpdatePlanInput,
  UpdateTaskInput,
} from './care-plans.schemas';
import { CarePlanItem } from './entities/care-plan-item.entity';
import { CarePlanRecord } from './entities/care-plan-record.entity';

export interface CarePlanSummary {
  id: string;
  patientProfileId: string;
  patientName: string;
  title: string;
  status: CarePlanStatus;
  periodStart: string | null;
  periodEnd: string | null;
  updatedAt: string;
  progress: { completed: number; total: number };
}

export interface GoalView {
  id: string;
  description: string;
  status: GoalStatus;
  priority: string | null;
  targetDate: string | null;
}

export interface TaskView {
  id: string;
  carePlanId: string;
  planTitle?: string;
  description: string;
  status: TaskStatus;
  priority: string;
  dueDate: string | null;
  owner: TaskOwner;
  completedAt: string | null;
}

export interface CarePlanDetail extends CarePlanSummary {
  description: string | null;
  authorName: string | null;
  fhirId: string;
  goals: GoalView[];
  tasks: TaskView[];
  canEdit: boolean;
}

@Injectable()
export class CarePlansService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: PatientAccessService,
    private readonly authz: AuthorizationService,
    private readonly audit: AuditService,
    private readonly gateway: MedplumGateway,
    private readonly fhir: FhirCarePlanService,
    private readonly practitioners: FhirCareTeamService,
    private readonly consentPolicy: ConsentPolicyService,
    private readonly notifications: NotificationsService,
  ) {}

  // ------------------------------------------------------------------ plans

  async create(actor: Actor, input: CreatePlanInput): Promise<CarePlanDetail> {
    const ctx = await this.access.authorize(actor, 'carePlan.write', input.patientProfileId);
    const patientFhirId = await this.clinicalPreconditions(ctx);
    await this.consentPolicy.require(actor, ctx.profile.id, ctx.organizationId, 'clinical.write');
    const author = await this.authorReference(actor, ctx.organizationId);
    const careTeam = await this.dataSource.getRepository(FhirResourceLink).findOne({
      where: { localType: 'PatientProfile', localId: ctx.profile.id, resourceType: 'CareTeam', syncStatus: 'SYNCED' },
    });
    const rec = await this.dataSource.getRepository(CarePlanRecord).save(
      this.dataSource.getRepository(CarePlanRecord).create({
        organizationId: ctx.organizationId,
        patientProfileId: ctx.profile.id,
        status: 'DRAFT',
        createdByUserId: actor.userId,
      }),
    );
    try {
      const plan = await this.fhir.create<CarePlan>(
        {
          resourceType: 'CarePlan',
          status: 'draft',
          intent: 'plan',
          title: input.title,
          description: input.description || undefined,
          subject: reference('Patient', patientFhirId),
          period: input.periodStart || input.periodEnd ? { start: input.periodStart, end: input.periodEnd } : undefined,
          author,
          careTeam: careTeam?.fhirId ? [reference('CareTeam', careTeam.fhirId)] : undefined,
          created: new Date().toISOString(),
        },
        rec.id,
        ctx,
      );
      await this.dataSource
        .getRepository(CarePlanRecord)
        .update({ id: rec.id }, { fhirId: plan.id, versionId: plan.meta?.versionId ?? null });
    } catch (err) {
      await this.dataSource.getRepository(CarePlanRecord).delete({ id: rec.id });
      throw err;
    }
    await this.recordAudit(actor, ctx, 'carePlan.created', rec.id);
    return this.detail(actor, rec.id);
  }

  async update(actor: Actor, planId: string, input: UpdatePlanInput): Promise<CarePlanDetail> {
    const { rec, ctx } = await this.loadPlan(actor, planId, 'carePlan.write');
    if (isPlanClosed(rec.status)) throw invalidTransition(rec.status, rec.status);
    const saved = await this.fhir.update(
      'CarePlan',
      rec.fhirId!,
      rec.versionId!,
      (p) => ({
        ...p,
        title: input.title ?? p.title,
        description: input.description === undefined ? p.description : input.description || undefined,
        period:
          input.periodStart !== undefined || input.periodEnd !== undefined
            ? { start: input.periodStart ?? p.period?.start, end: input.periodEnd ?? p.period?.end }
            : p.period,
      }),
      ctx,
    );
    await this.dataSource
      .getRepository(CarePlanRecord)
      .update({ id: rec.id }, { versionId: saved.meta?.versionId ?? null });
    await this.recordAudit(actor, ctx, 'carePlan.updated', rec.id, { fields: Object.keys(input).join(',') });
    return this.detail(actor, rec.id);
  }

  async transition(actor: Actor, planId: string, to: CarePlanStatus): Promise<CarePlanDetail> {
    const { rec, ctx } = await this.loadPlan(actor, planId, 'carePlan.write');
    if (!canTransitionPlan(rec.status, to)) throw invalidTransition(rec.status, to);
    if (to === 'COMPLETED') {
      // A plan is finished only when its work is: every task done or cancelled.
      const open = await this.dataSource
        .getRepository(CarePlanItem)
        .count({ where: { carePlanId: rec.id, kind: 'TASK', status: In(['REQUESTED', 'IN_PROGRESS']) } });
      if (open) {
        throw conflict(
          `Complete or cancel the ${open} open task${open === 1 ? '' : 's'} before completing this care plan`,
        );
      }
    }
    const saved = await this.fhir.update(
      'CarePlan',
      rec.fhirId!,
      rec.versionId!,
      (p) => ({ ...p, status: CARE_PLAN_FHIR[to] }),
      ctx,
    );
    await this.dataSource
      .getRepository(CarePlanRecord)
      .update({ id: rec.id }, { status: to, versionId: saved.meta?.versionId ?? null });
    await this.recordAudit(actor, ctx, 'carePlan.status_changed', rec.id, { from: rec.status, to });
    if (to === 'ACTIVE' && rec.status === 'DRAFT') {
      await this.notifyPatient(
        ctx,
        'carePlan.activated',
        'New care plan',
        'Your care team shared a care plan with you.',
        `/patient/care-plans/${rec.id}`,
        true,
      );
    }
    return this.detail(actor, rec.id);
  }

  async detail(actor: Actor, planId: string): Promise<CarePlanDetail> {
    const { rec, ctx } = await this.loadPlan(actor, planId, 'carePlan.read');
    const [plan, items, author] = await Promise.all([
      this.fhir.read('CarePlan', rec.fhirId!, ctx),
      this.dataSource.getRepository(CarePlanItem).find({ where: { carePlanId: rec.id }, order: { createdAt: 'ASC' } }),
      this.dataSource.getRepository(User).findOne({ where: { id: rec.createdByUserId } }),
    ]);
    await this.reconcilePlanStatus(rec, plan);
    const goals = await Promise.all(
      items
        .filter((i) => i.kind === 'GOAL' && i.fhirId)
        .map((i) => this.fhir.read('Goal', i.fhirId!, ctx).then((g) => goalView(i, g))),
    );
    const tasks = await Promise.all(
      items
        .filter((i) => i.kind === 'TASK' && i.fhirId)
        .map((i) => this.fhir.read('Task', i.fhirId!, ctx).then((t) => taskView(i, rec.id, t))),
    );
    return {
      ...summary(rec, plan, ctx.profile.displayName, items),
      description: plan.description ?? null,
      authorName: author?.fullName ?? null,
      fhirId: plan.id,
      goals,
      tasks,
      canEdit: !ctx.decision.reason.startsWith('PATIENT:') && !isPlanClosed(rec.status),
    };
  }

  async listForPatient(actor: Actor, patientProfileId: string): Promise<CarePlanSummary[]> {
    const ctx = await this.access.authorize(actor, 'carePlan.read', patientProfileId);
    this.requireIntegration();
    const isPatient = ctx.decision.reason.startsWith('PATIENT:');
    const recs = await this.dataSource
      .getRepository(CarePlanRecord)
      .find({ where: { patientProfileId }, order: { updatedAt: 'DESC' } });
    return this.summaries(
      recs.filter((r) => r.fhirId && !(isPatient && r.status === 'DRAFT')),
      ctx,
    );
  }

  /** Clinician work list: plans of patients actively assigned to the caller in the organization. */
  async listAssigned(actor: Actor, q: ListPlansQuery): Promise<Page<CarePlanSummary>> {
    await this.authz.authorize(actor, 'carePlan.read', {
      organizationId: q.organizationId,
      careTeamUserIds: [actor.userId],
      resourceType: 'Organization',
      resourceId: q.organizationId,
    });
    if (!this.authz.organizationsFor(actor, 'carePlan.read', ['careTeam']).includes(q.organizationId))
      throw forbidden();
    this.requireIntegration();
    const qb = this.dataSource
      .getRepository(CarePlanRecord)
      .createQueryBuilder('r')
      .where('r.organization_id = :org AND r.fhir_id IS NOT NULL', { org: q.organizationId })
      .andWhere(
        `EXISTS (SELECT 1 FROM care_team_assignments a WHERE a.patient_profile_id = r.patient_profile_id AND a.member_user_id = :me AND a.ended_at IS NULL)`,
        { me: actor.userId },
      );
    if (q.status) qb.andWhere('r.status = :status', { status: q.status });
    const [recs, total] = await qb
      .orderBy('r.updated_at', 'DESC')
      .skip((q.page - 1) * q.pageSize)
      .take(q.pageSize)
      .getManyAndCount();
    const items: CarePlanSummary[] = [];
    for (const r of recs) {
      const ctx = await this.access.authorize(actor, 'carePlan.read', r.patientProfileId);
      items.push(...(await this.summaries([r], ctx)));
    }
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  // ------------------------------------------------------------------ goals

  async addGoal(actor: Actor, planId: string, input: AddGoalInput): Promise<GoalView> {
    const { rec, ctx } = await this.loadPlan(actor, planId, 'carePlan.write');
    if (isPlanClosed(rec.status)) throw invalidTransition(rec.status, rec.status);
    const patientFhirId = await this.clinicalPreconditions(ctx);
    const item = await this.newItem(rec.id, 'GOAL', 'ACTIVE', null, actor.userId);
    try {
      const goal = await this.fhir.create<Goal>(
        {
          resourceType: 'Goal',
          lifecycleStatus: 'active',
          description: { text: input.description },
          subject: reference('Patient', patientFhirId),
          priority: {
            coding: [
              { system: 'http://terminology.hl7.org/CodeSystem/goal-priority', code: `${input.priority}-priority` },
            ],
            text: input.priority,
          },
          target: input.targetDate ? [{ dueDate: input.targetDate }] : undefined,
          expressedBy: await this.authorReference(actor, ctx.organizationId),
          startDate: new Date().toISOString().slice(0, 10),
        },
        item.id,
        ctx,
      );
      await this.dataSource
        .getRepository(CarePlanItem)
        .update({ id: item.id }, { fhirId: goal.id, versionId: goal.meta?.versionId ?? null });
      await this.linkToPlan(rec, ctx, (p) => ({ ...p, goal: [...(p.goal ?? []), reference('Goal', goal.id)] }));
      await this.recordAudit(actor, ctx, 'goal.created', rec.id, { goalId: item.id });
      return goalView(item, goal);
    } catch (err) {
      if (!(await this.dataSource.getRepository(CarePlanItem).findOneBy({ id: item.id }))?.fhirId) {
        await this.dataSource.getRepository(CarePlanItem).delete({ id: item.id });
      }
      throw err;
    }
  }

  async updateGoal(actor: Actor, goalId: string, input: UpdateGoalInput): Promise<GoalView> {
    const { item, rec, ctx } = await this.loadItem(actor, goalId, 'GOAL', 'carePlan.write');
    if (isPlanClosed(rec.status)) throw invalidTransition(rec.status, rec.status);
    const from = item.status as GoalStatus;
    if (input.status && input.status !== from && !canTransitionGoal(from, input.status))
      throw invalidTransition(from, input.status);
    const saved = await this.fhir.update(
      'Goal',
      item.fhirId!,
      item.versionId!,
      (g) => ({
        ...g,
        lifecycleStatus: input.status ? GOAL_FHIR[input.status] : g.lifecycleStatus,
        achievementStatus:
          input.status === 'COMPLETED'
            ? { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/goal-achievement', code: 'achieved' }] }
            : g.achievementStatus,
        description: input.description ? { text: input.description } : g.description,
        target: input.targetDate ? [{ dueDate: input.targetDate }] : g.target,
      }),
      ctx,
    );
    const status = input.status ?? from;
    await this.dataSource
      .getRepository(CarePlanItem)
      .update({ id: item.id }, { status, versionId: saved.meta?.versionId ?? null });
    await this.recordAudit(actor, ctx, 'goal.updated', rec.id, { goalId: item.id, from, to: status });
    return goalView({ ...item, status }, saved);
  }

  // ------------------------------------------------------------------ tasks

  async addTask(actor: Actor, planId: string, input: AddTaskInput): Promise<TaskView> {
    const { rec, ctx } = await this.loadPlan(actor, planId, 'carePlan.write');
    if (isPlanClosed(rec.status)) throw invalidTransition(rec.status, rec.status);
    const patientFhirId = await this.clinicalPreconditions(ctx);
    const requester = await this.authorReference(actor, ctx.organizationId);
    const careTeam = await this.dataSource.getRepository(FhirResourceLink).findOne({
      where: { localType: 'PatientProfile', localId: ctx.profile.id, resourceType: 'CareTeam', syncStatus: 'SYNCED' },
    });
    const owner: NonNullable<Task['owner']> =
      input.owner === 'PATIENT'
        ? reference('Patient', patientFhirId)
        : careTeam?.fhirId
          ? reference('CareTeam', careTeam.fhirId)
          : requester;
    const item = await this.newItem(rec.id, 'TASK', 'REQUESTED', input.owner, actor.userId);
    try {
      const task = await this.fhir.create<Task>(
        {
          resourceType: 'Task',
          status: 'requested',
          intent: 'plan',
          priority: input.priority,
          description: input.description,
          for: reference('Patient', patientFhirId),
          basedOn: [reference('CarePlan', rec.fhirId!)],
          owner,
          requester,
          authoredOn: new Date().toISOString(),
          restriction: input.dueDate ? { period: { end: input.dueDate } } : undefined,
        },
        item.id,
        ctx,
      );
      await this.dataSource
        .getRepository(CarePlanItem)
        .update({ id: item.id }, { fhirId: task.id, versionId: task.meta?.versionId ?? null });
      await this.linkToPlan(rec, ctx, (p) => ({
        ...p,
        activity: [...(p.activity ?? []), { reference: reference('Task', task.id) }],
      }));
      await this.recordAudit(actor, ctx, 'task.created', rec.id, { taskId: item.id, owner: input.owner });
      if (input.owner === 'PATIENT' && rec.status === 'ACTIVE') {
        // Optional message: email only if the patient's communications consent allows it.
        const comms = await this.consentPolicy.evaluate(ctx.profile.id, ctx.organizationId, 'communications.optional');
        await this.notifyPatient(
          ctx,
          'task.assigned',
          'New task',
          'Your care team added a task for you.',
          '/patient/tasks',
          true,
          comms.allowed,
        );
      }
      return taskView(item, rec.id, task);
    } catch (err) {
      if (!(await this.dataSource.getRepository(CarePlanItem).findOneBy({ id: item.id }))?.fhirId) {
        await this.dataSource.getRepository(CarePlanItem).delete({ id: item.id });
      }
      throw err;
    }
  }

  /**
   * Clinicians may make any valid change on their patients' tasks. Patients may only start or complete tasks they
   * own on their own ACTIVE plans, and may not change task content.
   */
  async updateTask(actor: Actor, taskId: string, input: UpdateTaskInput): Promise<TaskView> {
    const { item, rec, ctx } = await this.loadItem(actor, taskId, 'TASK', 'task.complete');
    const asPatient = ctx.decision.reason.startsWith('PATIENT:');
    if (asPatient) {
      const contentChange =
        input.description !== undefined || input.dueDate !== undefined || input.priority !== undefined;
      if (contentChange || item.taskOwner !== 'PATIENT' || input.status === 'CANCELLED')
        throw forbidden('You can only start or complete tasks assigned to you');
    }
    if (rec.status !== 'ACTIVE' && (asPatient || input.status)) throw invalidTransition(rec.status, 'task update');
    const from = item.status as TaskStatus;
    if (input.status && !canTransitionTask(from, input.status)) throw invalidTransition(from, input.status);
    const saved = await this.fhir.update(
      'Task',
      item.fhirId!,
      item.versionId!,
      (t) => ({
        ...t,
        status: input.status ? TASK_FHIR[input.status] : t.status,
        description: input.description ?? t.description,
        priority: input.priority ?? t.priority,
        restriction: input.dueDate
          ? { ...t.restriction, period: { ...t.restriction?.period, end: input.dueDate } }
          : t.restriction,
        executionPeriod:
          input.status === 'COMPLETED' ? { ...t.executionPeriod, end: new Date().toISOString() } : t.executionPeriod,
        lastModified: new Date().toISOString(),
      }),
      ctx,
    );
    const status = input.status ?? from;
    await this.dataSource
      .getRepository(CarePlanItem)
      .update({ id: item.id }, { status, versionId: saved.meta?.versionId ?? null });
    await this.recordAudit(
      actor,
      ctx,
      status === 'COMPLETED' && from !== 'COMPLETED' ? 'task.completed' : 'task.updated',
      rec.id,
      { taskId: item.id, from, to: status, by: asPatient ? 'PATIENT' : 'CLINICIAN' },
    );
    return taskView({ ...item, status }, rec.id, saved);
  }

  /** The signed-in patient's tasks on ACTIVE plans, soonest due first. */
  async myTasks(actor: Actor, organizationId?: string): Promise<TaskView[]> {
    const orgId = this.access.patientOrganization(actor, organizationId);
    const profile = orgId ? await this.access.findOwnProfile(actor, orgId) : null;
    if (!profile) throw notFound('Patient');
    const ctx = await this.access.authorize(actor, 'carePlan.read', profile.id);
    this.requireIntegration();
    const plans = await this.dataSource
      .getRepository(CarePlanRecord)
      .find({ where: { patientProfileId: profile.id, status: 'ACTIVE' } });
    if (!plans.length) return [];
    const items = await this.dataSource
      .getRepository(CarePlanItem)
      .find({ where: { carePlanId: In(plans.map((p) => p.id)), kind: 'TASK' } });
    const planTitles = new Map<string, string>();
    await Promise.all(
      plans.map(async (p) =>
        planTitles.set(p.id, (await this.fhir.read('CarePlan', p.fhirId!, ctx)).title ?? 'Care plan'),
      ),
    );
    const views = await Promise.all(
      items
        .filter((i) => i.fhirId)
        .map(async (i) => ({
          ...taskView(i, i.carePlanId, await this.fhir.read('Task', i.fhirId!, ctx)),
          planTitle: planTitles.get(i.carePlanId),
        })),
    );
    return views.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  }

  // ------------------------------------------------------------------ helpers

  private requireIntegration(): void {
    if (!this.gateway.enabled) throw new IntegrationDisabledError();
  }

  /** Patient must be active with a synchronised FHIR Patient. Returns the FHIR Patient id. */
  private async clinicalPreconditions(ctx: PatientContext): Promise<string> {
    this.requireIntegration();
    if (ctx.profile.status !== 'ACTIVE') throw conflict('Care plans can only be created for active patients');
    const link = await this.dataSource
      .getRepository(FhirResourceLink)
      .findOne({ where: { localType: 'PatientProfile', localId: ctx.profile.id, resourceType: 'Patient' } });
    if (link?.syncStatus !== 'SYNCED' || !link.fhirId) throw conflict("The patient's FHIR record is not available yet");
    return link.fhirId;
  }

  private async authorReference(actor: Actor, organizationId: string) {
    const user = await this.dataSource.getRepository(User).findOneByOrFail({ id: actor.userId });
    return this.practitioners.ensurePractitioner(user.id, user.fullName, organizationId);
  }

  private async loadPlan(actor: Actor, planId: string, action: 'carePlan.read' | 'carePlan.write') {
    const rec = await this.dataSource.getRepository(CarePlanRecord).findOne({ where: { id: planId } });
    if (!rec?.fhirId) throw notFound('Care plan');
    const ctx = await this.access.authorize(actor, action, rec.patientProfileId);
    if (ctx.decision.reason.startsWith('PATIENT:') && rec.status === 'DRAFT') throw notFound('Care plan');
    if (action === 'carePlan.write') {
      this.requireIntegration();
      await this.consentPolicy.require(actor, rec.patientProfileId, ctx.organizationId, 'clinical.write');
    }
    return { rec, ctx };
  }

  private async loadItem(
    actor: Actor,
    itemId: string,
    kind: 'GOAL' | 'TASK',
    action: 'carePlan.write' | 'task.complete',
  ) {
    const item = await this.dataSource.getRepository(CarePlanItem).findOne({ where: { id: itemId, kind } });
    const rec =
      item && (await this.dataSource.getRepository(CarePlanRecord).findOne({ where: { id: item.carePlanId } }));
    if (!item?.fhirId || !rec?.fhirId) throw notFound(kind === 'GOAL' ? 'Goal' : 'Task');
    const ctx = await this.access.authorize(actor, action, rec.patientProfileId);
    if (ctx.decision.reason.startsWith('PATIENT:') && rec.status === 'DRAFT') throw notFound('Task');
    this.requireIntegration();
    // Clinician changes are clinical writes; a patient acting on their own task is not consent-gated.
    if (!ctx.decision.reason.startsWith('PATIENT:'))
      await this.consentPolicy.require(actor, rec.patientProfileId, ctx.organizationId, 'clinical.write');
    return { item, rec, ctx };
  }

  private newItem(
    carePlanId: string,
    kind: 'GOAL' | 'TASK',
    status: GoalStatus | TaskStatus,
    taskOwner: TaskOwner | null,
    userId: string,
  ) {
    const repo = this.dataSource.getRepository(CarePlanItem);
    return repo.save(repo.create({ carePlanId, kind, status, taskOwner, createdByUserId: userId }));
  }

  private async linkToPlan(
    rec: CarePlanRecord,
    ctx: PatientContext,
    mutate: (p: CarePlan & { id: string }) => CarePlan & { id: string },
  ): Promise<void> {
    const fresh = await this.dataSource.getRepository(CarePlanRecord).findOneByOrFail({ id: rec.id });
    const saved = await this.fhir.update('CarePlan', fresh.fhirId!, fresh.versionId!, mutate, ctx);
    await this.dataSource
      .getRepository(CarePlanRecord)
      .update({ id: rec.id }, { versionId: saved.meta?.versionId ?? null });
  }

  /** FHIR is authoritative: if the status changed outside CareNexus, refresh the local projection. */
  private async reconcilePlanStatus(rec: CarePlanRecord, plan: CarePlan): Promise<void> {
    const status = CARE_PLAN_FROM_FHIR[plan.status] as CarePlanStatus | undefined;
    if (status && (status !== rec.status || plan.meta?.versionId !== rec.versionId)) {
      await this.dataSource
        .getRepository(CarePlanRecord)
        .update({ id: rec.id }, { status, versionId: plan.meta?.versionId ?? rec.versionId });
      rec.status = status;
      rec.versionId = plan.meta?.versionId ?? rec.versionId;
    }
  }

  private async summaries(recs: CarePlanRecord[], ctx: PatientContext): Promise<CarePlanSummary[]> {
    if (!recs.length) return [];
    const items = await this.dataSource
      .getRepository(CarePlanItem)
      .find({ where: { carePlanId: In(recs.map((r) => r.id)), kind: 'TASK' } });
    return Promise.all(
      recs.map(async (r) => {
        const plan = await this.fhir.read('CarePlan', r.fhirId!, ctx);
        await this.reconcilePlanStatus(r, plan);
        return summary(
          r,
          plan,
          ctx.profile.displayName,
          items.filter((i) => i.carePlanId === r.id),
        );
      }),
    );
  }

  private async notifyPatient(
    ctx: PatientContext,
    kind: string,
    title: string,
    message: string,
    link: string,
    email: boolean,
    emailAllowed = true,
  ) {
    if (!ctx.profile.userId) return;
    await this.dataSource.transaction((em) =>
      this.notifications.notify(em, {
        userId: ctx.profile.userId!,
        organizationId: ctx.organizationId,
        kind,
        title,
        message,
        link,
        email,
        emailAllowed,
      }),
    );
  }

  private recordAudit(
    actor: Actor,
    ctx: PatientContext & { decision: Decision },
    action: string,
    planId: string,
    metadata: Record<string, string> = {},
  ) {
    return this.audit.record({
      action,
      outcome: 'SUCCESS',
      actorUserId: actor.userId,
      organizationId: ctx.organizationId,
      resourceType: 'CarePlan',
      resourceId: planId,
      policyDecision: ctx.decision.reason,
      metadata: { ...metadata, patientProfileId: ctx.profile.id },
    });
  }
}

function summary(rec: CarePlanRecord, plan: CarePlan, patientName: string, items: CarePlanItem[]): CarePlanSummary {
  const tasks = items.filter((i) => i.kind === 'TASK' && i.status !== 'CANCELLED');
  return {
    id: rec.id,
    patientProfileId: rec.patientProfileId,
    patientName,
    title: plan.title ?? 'Care plan',
    status: rec.status,
    periodStart: plan.period?.start ?? null,
    periodEnd: plan.period?.end ?? null,
    updatedAt: plan.meta?.lastUpdated ?? rec.updatedAt.toISOString(),
    progress: { completed: tasks.filter((t) => t.status === 'COMPLETED').length, total: tasks.length },
  };
}

function goalView(item: Pick<CarePlanItem, 'id' | 'status'>, g: Goal): GoalView {
  return {
    id: item.id,
    description: g.description?.text ?? '',
    status: (GOAL_FROM_FHIR[g.lifecycleStatus] as GoalStatus | undefined) ?? (item.status as GoalStatus),
    priority: g.priority?.text ?? null,
    targetDate: g.target?.[0]?.dueDate ?? null,
  };
}

function taskView(item: Pick<CarePlanItem, 'id' | 'status' | 'taskOwner'>, carePlanId: string, t: Task): TaskView {
  return {
    id: item.id,
    carePlanId,
    description: t.description ?? '',
    status: (TASK_FROM_FHIR[t.status] as TaskStatus | undefined) ?? (item.status as TaskStatus),
    priority: t.priority ?? 'routine',
    dueDate: t.restriction?.period?.end ?? null,
    owner: item.taskOwner ?? 'CARE_TEAM',
    completedAt: t.status === 'completed' ? (t.executionPeriod?.end ?? null) : null,
  };
}
