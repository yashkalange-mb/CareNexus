import { HttpStatus, Injectable, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { PinoLogger } from 'nestjs-pino';
import { DataSource, EntityManager, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import type { Actor } from '../authorization/roles';
import { DomainEvents } from '../common/events/domain-events';
import { AppException, invalidTransition, notFound } from '../common/http/app-exception';
import { ErrorCode } from '../common/http/error-codes';
import type { Page } from '../common/validation/common.schemas';
import { ConsentService, ConsentStatusView } from '../consent/consent.service';
import { FhirResourceLink } from '../medplum/entities/fhir-resource-link.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { OutboxService } from '../outbox/outbox.service';
import { PatientProfile } from '../patients/entities/patient-profile.entity';
import { PatientAccessService } from '../patients/patient-access.service';
import { IdentityReview, IdentityReviewDecision } from './entities/identity-review.entity';
import { OnboardingCase, OnboardingDraft } from './entities/onboarding-case.entity';
import { OnboardingTransition } from './entities/onboarding-transition.entity';
import { ActorKind, canTransition, OnboardingStatus, QUEUE_FILTERS, TERMINAL } from './onboarding-state-machine';
import { QueueQuery, submissionSchema } from './onboarding.schemas';

export const FHIR_PATIENT_ENSURE = 'fhir.patient.ensure';

export interface QueueItem {
  id: string;
  patientProfileId: string;
  patientName: string;
  email: string;
  status: OnboardingStatus;
  submittedAt: string | null;
  updatedAt: string;
}

export interface OnboardingCaseView {
  id: string;
  organizationId: string;
  patientProfileId: string;
  status: OnboardingStatus;
  patientName: string;
  email: string;
  draft: OnboardingDraft | null;
  correctionsRequestedReason: string | null;
  closedReason: string | null;
  submittedAt: string | null;
  activatedAt: string | null;
  fhirSync: { status: string; errorClass: string | null } | null;
  transitions: Array<{ from: string | null; to: string; actorKind: ActorKind; reason: string | null; at: string }>;
  identityReviews: Array<{ decision: IdentityReviewDecision; reason: string | null; at: string }>;
  consents: ConsentStatusView[];
}

@Injectable()
export class OnboardingService implements OnModuleInit {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authz: AuthorizationService,
    private readonly access: PatientAccessService,
    private readonly consent: ConsentService,
    private readonly audit: AuditService,
    private readonly events: DomainEvents,
    private readonly outbox: OutboxService,
    private readonly notifications: NotificationsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext('OnboardingService');
  }

  onModuleInit(): void {
    this.events.on('emailVerified', (em, { userId }) => this.onEmailVerified(em, userId));
    this.events.on('consentChanged', (em, { patientProfileId }) => this.reevaluateConsent(em, patientProfileId));
    this.events.on('consentDocumentPublished', (em, { organizationId }) =>
      this.reevaluateOrganization(em, organizationId),
    );
  }

  // ------------------------------------------------------------------ state machine core

  /** The only code path that changes a case status. Caller must hold the case row lock within `em`. */
  async transition(
    em: EntityManager,
    kase: OnboardingCase,
    to: OnboardingStatus,
    by: ActorKind,
    actorUserId: string | null,
    reason?: string,
  ): Promise<void> {
    if (!canTransition(kase.status, to, by)) throw invalidTransition(kase.status, to);
    const from = kase.status;
    kase.status = to;
    await em.getRepository(OnboardingCase).update({ id: kase.id }, { status: to });
    await em
      .getRepository(OnboardingTransition)
      .insert({ caseId: kase.id, fromStatus: from, toStatus: to, actorUserId, actorKind: by, reason: reason ?? null });
    await this.audit.record(
      {
        action: 'onboarding.transitioned',
        outcome: 'SUCCESS',
        actorUserId,
        organizationId: kase.organizationId,
        resourceType: 'OnboardingCase',
        resourceId: kase.id,
        metadata: { from, to, by },
      },
      em,
    );
  }

  /** Records the creation of a case (no prior state). */
  async recordCreation(em: EntityManager, kase: OnboardingCase, actorUserId: string): Promise<void> {
    await em
      .getRepository(OnboardingTransition)
      .insert({ caseId: kase.id, fromStatus: null, toStatus: kase.status, actorUserId, actorKind: 'STAFF' });
  }

  private lockCase(
    em: EntityManager,
    where: { id?: string; patientProfileId?: string },
  ): Promise<OnboardingCase | null> {
    return em.getRepository(OnboardingCase).findOne({ where, lock: { mode: 'pessimistic_write' } });
  }

  private async onEmailVerified(em: EntityManager, userId: string): Promise<void> {
    const cases = await em
      .getRepository(OnboardingCase)
      .createQueryBuilder('c')
      .innerJoin(PatientProfile, 'p', 'p.id = c.patient_profile_id')
      .where('p.user_id = :userId AND c.status = :status', { userId, status: 'EMAIL_PENDING' })
      .setLock('pessimistic_write', undefined, ['c'])
      .getMany();
    for (const kase of cases) await this.advanceVerified(em, kase);
  }

  /** EMAIL_PENDING → EMAIL_VERIFIED → INFORMATION_PENDING (system transitions). */
  async advanceVerified(em: EntityManager, kase: OnboardingCase): Promise<void> {
    await this.transition(em, kase, 'EMAIL_VERIFIED', 'SYSTEM', null, 'Email address verified');
    await this.transition(em, kase, 'INFORMATION_PENDING', 'SYSTEM', null);
  }

  private async reevaluateConsent(em: EntityManager, patientProfileId: string): Promise<void> {
    const kase = await this.lockCase(em, { patientProfileId });
    if (!kase || (kase.status !== 'CONSENT_PENDING' && kase.status !== 'READY_FOR_ACTIVATION')) return;
    const satisfied = await this.consent.requiredConsentsSatisfied(patientProfileId, kase.organizationId, em);
    if (satisfied && kase.status === 'CONSENT_PENDING') {
      await this.transition(
        em,
        kase,
        'READY_FOR_ACTIVATION',
        'SYSTEM',
        null,
        'All required consent documents accepted',
      );
    } else if (!satisfied && kase.status === 'READY_FOR_ACTIVATION') {
      await this.transition(em, kase, 'CONSENT_PENDING', 'SYSTEM', null, 'Required consent outstanding');
    }
  }

  private async reevaluateOrganization(em: EntityManager, organizationId: string): Promise<void> {
    const cases = await em
      .getRepository(OnboardingCase)
      .find({ where: { organizationId, status: In(['CONSENT_PENDING', 'READY_FOR_ACTIVATION']) } });
    for (const c of cases) await this.reevaluateConsent(em, c.patientProfileId);
  }

  // ------------------------------------------------------------------ patient self-service

  private async ownCase(
    actor: Actor,
    organizationId?: string,
  ): Promise<{ profile: PatientProfile; kase: OnboardingCase }> {
    const orgId = this.access.patientOrganization(actor, organizationId);
    const profile = orgId ? await this.access.findOwnProfile(actor, orgId) : null;
    const kase = profile
      ? await this.dataSource.getRepository(OnboardingCase).findOne({ where: { patientProfileId: profile.id } })
      : null;
    if (!profile || !kase) throw notFound('Onboarding case');
    return { profile, kase };
  }

  async getMine(actor: Actor, organizationId?: string): Promise<OnboardingCaseView> {
    const { kase } = await this.ownCase(actor, organizationId);
    return this.view(actor, kase.id, 'onboarding.case.read');
  }

  async saveDraft(
    actor: Actor,
    organizationId: string | undefined,
    patch: OnboardingDraft,
  ): Promise<OnboardingCaseView> {
    const { kase } = await this.ownCase(actor, organizationId);
    await this.access.authorize(actor, 'onboarding.case.update', kase.patientProfileId);
    await this.dataSource.transaction(async (em) => {
      const locked = (await this.lockCase(em, { id: kase.id }))!;
      if (locked.status !== 'INFORMATION_PENDING') throw invalidTransition(locked.status, 'INFORMATION_PENDING');
      // Explicit field mapping (no mass assignment): patch is already restricted to whitelisted keys by Joi.
      const draft: OnboardingDraft = { ...(locked.draft ?? {}), ...patch };
      await em.getRepository(OnboardingCase).update({ id: locked.id }, { draft });
      await this.audit.record(
        {
          action: 'onboarding.draft_saved',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: locked.organizationId,
          resourceType: 'OnboardingCase',
          resourceId: locked.id,
          metadata: { fields: Object.keys(patch).join(',') },
        },
        em,
      );
    });
    return this.view(actor, kase.id, 'onboarding.case.read');
  }

  async submit(actor: Actor, organizationId?: string): Promise<OnboardingCaseView> {
    const { kase } = await this.ownCase(actor, organizationId);
    await this.access.authorize(actor, 'onboarding.case.update', kase.patientProfileId);
    await this.dataSource.transaction(async (em) => {
      const locked = (await this.lockCase(em, { id: kase.id }))!;
      if (locked.status !== 'INFORMATION_PENDING') throw invalidTransition(locked.status, 'IDENTITY_REVIEW_PENDING');
      const { error, value } = submissionSchema.validate(locked.draft ?? {}, {
        abortEarly: false,
        allowUnknown: false,
      });
      if (error) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.VALIDATION_FAILED,
          'Onboarding information is incomplete',
          error.details.map((d) => ({ path: d.path.join('.'), issue: d.type })),
        );
      }
      await this.transition(em, locked, 'IDENTITY_REVIEW_PENDING', 'PATIENT', actor.userId, 'Information submitted');
      await em
        .getRepository(OnboardingCase)
        .update({ id: locked.id }, { submittedAt: new Date(), correctionsRequestedReason: null });
      // Refresh the documented projection used for directory search.
      await em.getRepository(PatientProfile).update(
        { id: locked.patientProfileId },
        {
          displayName: `${value.givenName} ${value.familyName}`,
          communicationPreference: value.communicationPreference ?? null,
        },
      );
    });
    return this.view(actor, kase.id, 'onboarding.case.read');
  }

  // ------------------------------------------------------------------ staff

  async queue(actor: Actor, q: QueueQuery): Promise<Page<QueueItem>> {
    await this.authz.authorize(actor, 'onboarding.queue.read', {
      organizationId: q.organizationId,
      resourceType: 'Organization',
      resourceId: q.organizationId,
    });
    const qb = this.dataSource
      .getRepository(OnboardingCase)
      .createQueryBuilder('c')
      .innerJoin(PatientProfile, 'p', 'p.id = c.patient_profile_id')
      .select([
        'c.id AS id',
        'c.patient_profile_id AS "patientProfileId"',
        'p.display_name AS "patientName"',
        'p.contact_email AS email',
        'c.status AS status',
        'c.submitted_at AS "submittedAt"',
        'c.updated_at AS "updatedAt"',
      ])
      .where('c.organization_id = :org', { org: q.organizationId });
    if (q.filter) qb.andWhere('c.status IN (:...statuses)', { statuses: QUEUE_FILTERS[q.filter] });
    if (q.search)
      qb.andWhere('(p.display_name ILIKE :s OR p.contact_email ILIKE :s)', {
        s: `%${q.search.replace(/[%_\\]/g, '\\$&')}%`,
      });
    const total = await qb.getCount();
    const rows = await qb
      .orderBy('c.updated_at', 'DESC')
      .offset((q.page - 1) * q.pageSize)
      .limit(q.pageSize)
      .getRawMany<QueueItem & { submittedAt: Date | null; updatedAt: Date }>();
    return {
      items: rows.map((r) => ({
        ...r,
        submittedAt: r.submittedAt ? new Date(r.submittedAt).toISOString() : null,
        updatedAt: new Date(r.updatedAt).toISOString(),
      })),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  async detail(actor: Actor, caseId: string): Promise<OnboardingCaseView> {
    return this.view(actor, caseId, 'onboarding.case.read');
  }

  async review(
    actor: Actor,
    caseId: string,
    decision: IdentityReviewDecision,
    reason?: string,
  ): Promise<OnboardingCaseView> {
    const kase = await this.findCase(caseId);
    await this.access.authorize(actor, 'onboarding.case.review', kase.patientProfileId);
    const target: Record<IdentityReviewDecision, OnboardingStatus> = {
      APPROVED: 'CONSENT_PENDING',
      CORRECTIONS_REQUESTED: 'INFORMATION_PENDING',
      REJECTED: 'REJECTED',
    };
    await this.dataSource.transaction(async (em) => {
      const locked = (await this.lockCase(em, { id: caseId }))!;
      if (locked.status !== 'IDENTITY_REVIEW_PENDING') throw invalidTransition(locked.status, target[decision]);
      await em
        .getRepository(IdentityReview)
        .insert({ caseId, reviewerUserId: actor.userId, decision, reason: reason ?? null });
      await this.transition(em, locked, target[decision], 'STAFF', actor.userId, reason);
      if (decision === 'CORRECTIONS_REQUESTED')
        await em.getRepository(OnboardingCase).update({ id: caseId }, { correctionsRequestedReason: reason ?? null });
      if (decision === 'REJECTED')
        await em.getRepository(OnboardingCase).update({ id: caseId }, { closedReason: reason ?? null });
      await this.audit.record(
        {
          action: 'onboarding.identity_reviewed',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: locked.organizationId,
          resourceType: 'OnboardingCase',
          resourceId: caseId,
          metadata: { decision },
        },
        em,
      );
      // Consent may already be complete (e.g. a returning patient); let the system advance if so.
      if (decision === 'APPROVED') await this.reevaluateConsent(em, locked.patientProfileId);
    });
    const headline: Record<IdentityReviewDecision, [string, string]> = {
      APPROVED: [
        'Information reviewed',
        'Your onboarding information was reviewed. Next, please review the consent documents.',
      ],
      CORRECTIONS_REQUESTED: ['Update requested', 'Your care team asked you to update some onboarding information.'],
      REJECTED: ['Registration update', 'There is an update about your CareNexus registration.'],
    };
    await this.notifyPatient(
      kase.patientProfileId,
      `onboarding.review_${decision.toLowerCase()}`,
      ...headline[decision],
    );
    return this.view(actor, caseId, 'onboarding.case.read');
  }

  async activate(actor: Actor, caseId: string): Promise<OnboardingCaseView> {
    const kase = await this.findCase(caseId);
    await this.access.authorize(actor, 'onboarding.case.activate', kase.patientProfileId);
    await this.dataSource.transaction(async (em) => {
      const locked = (await this.lockCase(em, { id: caseId }))!;
      if (locked.status !== 'READY_FOR_ACTIVATION') throw invalidTransition(locked.status, 'ACTIVE');
      const lastReview = await em
        .getRepository(IdentityReview)
        .findOne({ where: { caseId }, order: { createdAt: 'DESC' } });
      if (lastReview?.decision !== 'APPROVED') throw invalidTransition(locked.status, 'ACTIVE');
      if (!(await this.consent.requiredConsentsSatisfied(locked.patientProfileId, locked.organizationId, em))) {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.CONSENT_REQUIRED,
          'Required consent documents are not all accepted',
        );
      }
      await this.transition(em, locked, 'ACTIVE', 'STAFF', actor.userId, 'Activated');
      await em
        .getRepository(OnboardingCase)
        .update({ id: caseId }, { activatedAt: new Date(), activatedByUserId: actor.userId });
      await em.getRepository(PatientProfile).update({ id: locked.patientProfileId }, { status: 'ACTIVE' });
      await em
        .createQueryBuilder()
        .insert()
        .into(FhirResourceLink)
        .values({
          organizationId: locked.organizationId,
          localType: 'PatientProfile',
          localId: locked.patientProfileId,
          resourceType: 'Patient',
          syncStatus: 'PENDING',
        })
        .orIgnore()
        .execute();
      await this.outbox.enqueue(em, {
        type: FHIR_PATIENT_ENSURE,
        aggregateType: 'PatientProfile',
        aggregateId: locked.patientProfileId,
        organizationId: locked.organizationId,
      });
      await this.audit.record(
        {
          action: 'onboarding.activated',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: locked.organizationId,
          resourceType: 'OnboardingCase',
          resourceId: caseId,
        },
        em,
      );
    });
    await this.notifyPatient(
      kase.patientProfileId,
      'onboarding.activated',
      'Account active',
      'Your CareNexus account is now active.',
    );
    return this.view(actor, caseId, 'onboarding.case.read');
  }

  async cancel(actor: Actor, caseId: string, reason: string): Promise<OnboardingCaseView> {
    const kase = await this.findCase(caseId);
    await this.access.authorize(actor, 'onboarding.case.cancel', kase.patientProfileId);
    await this.dataSource.transaction(async (em) => {
      const locked = (await this.lockCase(em, { id: caseId }))!;
      if (TERMINAL.has(locked.status)) throw invalidTransition(locked.status, 'CANCELLED');
      await this.transition(em, locked, 'CANCELLED', 'STAFF', actor.userId, reason);
      await em.getRepository(OnboardingCase).update({ id: caseId }, { closedReason: reason });
      await em.query(
        `UPDATE patient_invitations SET revoked_at = now() WHERE patient_profile_id = $1 AND accepted_at IS NULL AND revoked_at IS NULL`,
        [locked.patientProfileId],
      );
      await em.getRepository(PatientProfile).update({ id: locked.patientProfileId }, { status: 'INACTIVE' });
    });
    return this.view(actor, caseId, 'onboarding.case.read');
  }

  // ------------------------------------------------------------------ helpers

  private async findCase(caseId: string): Promise<OnboardingCase> {
    const kase = await this.dataSource.getRepository(OnboardingCase).findOne({ where: { id: caseId } });
    if (!kase) throw notFound('Onboarding case');
    return kase;
  }

  private async view(actor: Actor, caseId: string, action: 'onboarding.case.read'): Promise<OnboardingCaseView> {
    const kase = await this.findCase(caseId);
    const { profile } = await this.access.authorize(actor, action, kase.patientProfileId);
    const [transitions, reviews, link, consents] = await Promise.all([
      this.dataSource.getRepository(OnboardingTransition).find({ where: { caseId }, order: { createdAt: 'ASC' } }),
      this.dataSource.getRepository(IdentityReview).find({ where: { caseId }, order: { createdAt: 'DESC' } }),
      this.dataSource
        .getRepository(FhirResourceLink)
        .findOne({ where: { localType: 'PatientProfile', localId: profile.id, resourceType: 'Patient' } }),
      this.consent.statusForProfile(profile.id, profile.organizationId),
    ]);
    return {
      id: kase.id,
      organizationId: kase.organizationId,
      patientProfileId: profile.id,
      status: kase.status,
      patientName: profile.displayName,
      email: profile.contactEmail,
      draft: kase.draft,
      correctionsRequestedReason: kase.correctionsRequestedReason,
      closedReason: kase.closedReason,
      submittedAt: kase.submittedAt?.toISOString() ?? null,
      activatedAt: kase.activatedAt?.toISOString() ?? null,
      fhirSync: link ? { status: link.syncStatus, errorClass: link.lastErrorClass } : null,
      transitions: transitions.map((t) => ({
        from: t.fromStatus,
        to: t.toStatus,
        actorKind: t.actorKind,
        reason: t.reason,
        at: t.createdAt.toISOString(),
      })),
      identityReviews: reviews.map((r) => ({ decision: r.decision, reason: r.reason, at: r.createdAt.toISOString() })),
      consents,
    };
  }

  /** In-app notification plus a generic, PHI-free email nudging the patient to sign in. */
  private async notifyPatient(patientProfileId: string, kind: string, title: string, message: string): Promise<void> {
    const profile = await this.dataSource.getRepository(PatientProfile).findOne({ where: { id: patientProfileId } });
    if (!profile?.userId) return;
    await this.dataSource.transaction((em) =>
      this.notifications.notify(em, {
        userId: profile.userId!,
        organizationId: profile.organizationId,
        kind,
        title,
        message,
        link: '/patient',
        email: true,
      }),
    );
  }
}
