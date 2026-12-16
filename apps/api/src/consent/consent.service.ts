import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { DataSource, EntityManager, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import type { Actor } from '../authorization/roles';
import { DomainEvents } from '../common/events/domain-events';
import { AppException, conflict, notFound } from '../common/http/app-exception';
import { ErrorCode } from '../common/http/error-codes';
import { OnboardingCase } from '../onboarding/entities/onboarding-case.entity';
import { PatientAccessService } from '../patients/patient-access.service';
import { DocumentConsentStatus, documentConsentStatus } from './consent-status';
import type { CreateDocumentInput, DecisionInput, DraftVersionInput } from './consent.schemas';
import { OutboxService } from '../outbox/outbox.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ConsentDecision } from './entities/consent-decision.entity';
import { ConsentDocument, ConsentDocumentType } from './entities/consent-document.entity';
import { ConsentDocumentVersion } from './entities/consent-document-version.entity';

export interface CurrentDocumentView {
  documentId: string;
  type: ConsentDocumentType;
  title: string;
  requiredForOnboarding: boolean;
  versionId: string;
  version: number;
  policyVersion: string;
  publishedAt: string | null;
  content: string;
  contentHash: string;
}

export interface ConsentStatusView {
  documentId: string;
  type: ConsentDocumentType;
  title: string;
  requiredForOnboarding: boolean;
  currentVersionId: string | null;
  currentVersion: number | null;
  status: DocumentConsentStatus;
  decidedVersion: number | null;
  decidedAt: string | null;
}

export interface DecisionHistoryView {
  id: string;
  documentId: string;
  documentTitle: string;
  version: number;
  decision: ConsentDecision['decision'];
  decidedAt: string;
  captureMethod: string;
  policyVersion: string;
  actorIsPatient: boolean;
  withdrawalReason: string | null;
}

/** Case states in which a patient may record consent decisions. */
const CONSENT_STEP_STATES = new Set(['CONSENT_PENDING', 'READY_FOR_ACTIVATION', 'ACTIVE']);

@Injectable()
export class ConsentService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authz: AuthorizationService,
    private readonly access: PatientAccessService,
    private readonly audit: AuditService,
    private readonly events: DomainEvents,
    private readonly outbox: OutboxService,
    private readonly notifications: NotificationsService,
  ) {}

  async listCurrentDocuments(actor: Actor, organizationId: string): Promise<CurrentDocumentView[]> {
    await this.authz.authorize(actor, 'consent.documents.read', {
      organizationId,
      resourceType: 'Organization',
      resourceId: organizationId,
    });
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT d.id AS document_id, d.type, d.title, d.required_for_onboarding, v.id AS version_id, v.version,
              v.policy_version, v.published_at, v.content, v.content_hash
         FROM consent_document_versions v
         JOIN consent_documents d ON d.id = v.document_id
        WHERE d.organization_id = $1 AND v.status = 'PUBLISHED'
        ORDER BY d.required_for_onboarding DESC, d.title`,
      [organizationId],
    );
    return rows.map((r) => ({
      documentId: r.document_id as string,
      type: r.type as ConsentDocumentType,
      title: r.title as string,
      requiredForOnboarding: r.required_for_onboarding as boolean,
      versionId: r.version_id as string,
      version: r.version as number,
      policyVersion: r.policy_version as string,
      publishedAt: r.published_at ? (r.published_at as Date).toISOString() : null,
      content: r.content as string,
      contentHash: r.content_hash as string,
    }));
  }

  async recordDecision(actor: Actor, input: DecisionInput): Promise<ConsentStatusView> {
    const version = await this.dataSource
      .getRepository(ConsentDocumentVersion)
      .findOne({ where: { id: input.documentVersionId } });
    const document =
      version && (await this.dataSource.getRepository(ConsentDocument).findOne({ where: { id: version.documentId } }));
    if (!version || !document || !actor.memberships.some((m) => m.organizationId === document.organizationId)) {
      throw notFound('Consent document version');
    }
    // Only the patient themself can decide (staff cannot record consent on a patient's behalf in this POC).
    await this.authz.authorize(actor, 'consent.decide', {
      organizationId: document.organizationId,
      patientUserId: actor.userId,
      resourceType: 'ConsentDocumentVersion',
      resourceId: version.id,
    });
    const profile = await this.access.findOwnProfile(actor, document.organizationId);
    if (!profile) throw notFound('Patient');
    if (version.status !== 'PUBLISHED')
      throw conflict('Only the current published version of a document can be decided on');

    await this.dataSource.transaction(async (em) => {
      const kase = await em
        .getRepository(OnboardingCase)
        .findOne({ where: { patientProfileId: profile.id }, lock: { mode: 'pessimistic_write' } });
      if (!kase || !CONSENT_STEP_STATES.has(kase.status)) {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.INVALID_STATE_TRANSITION,
          'Consent decisions are not available at this onboarding step',
        );
      }
      const previous = await em.getRepository(ConsentDecision).findOne({
        where: { patientProfileId: profile.id, documentId: document.id },
        order: { decidedAt: 'DESC', createdAt: 'DESC' },
      });
      const saved = await em.getRepository(ConsentDecision).save(
        em.getRepository(ConsentDecision).create({
          organizationId: document.organizationId,
          patientProfileId: profile.id,
          documentId: document.id,
          documentVersionId: version.id,
          decision: input.decision,
          actorUserId: actor.userId,
          captureMethod: 'PORTAL_SELF_SERVICE',
          policyVersion: version.policyVersion,
          supersedesDecisionId: previous?.id ?? null,
        }),
      );
      await this.audit.record(
        {
          action: 'consent.decision_recorded',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: document.organizationId,
          resourceType: 'ConsentDecision',
          resourceId: saved.id,
          metadata: {
            decision: input.decision,
            documentType: document.type,
            version: version.version,
            patientProfileId: profile.id,
          },
        },
        em,
      );
      await this.events.emit('consentChanged', em, { patientProfileId: profile.id });
      await this.queueFhirSync(em, profile.id, document.id, document.organizationId);
    });
    return (await this.statusForProfile(profile.id, document.organizationId)).find(
      (s) => s.documentId === document.id,
    )!;
  }

  /** Per-document consent status for a patient profile. */
  async statusForProfile(
    patientProfileId: string,
    organizationId: string,
    em: EntityManager = this.dataSource.manager,
  ): Promise<ConsentStatusView[]> {
    const documents = await em
      .getRepository(ConsentDocument)
      .find({ where: { organizationId }, order: { title: 'ASC' } });
    if (documents.length === 0) return [];
    const versions = await em.getRepository(ConsentDocumentVersion).find({
      where: { documentId: In(documents.map((d) => d.id)) },
      select: { id: true, documentId: true, version: true, status: true, materialChange: true },
    });
    const decisions = await em
      .getRepository(ConsentDecision)
      .find({ where: { patientProfileId }, order: { decidedAt: 'DESC', createdAt: 'DESC' } });
    return documents.map((d) => {
      const docVersions = versions.filter((v) => v.documentId === d.id);
      const current = docVersions.find((v) => v.status === 'PUBLISHED') ?? null;
      const latest = decisions.find((x) => x.documentId === d.id);
      return {
        documentId: d.id,
        type: d.type,
        title: d.title,
        requiredForOnboarding: d.requiredForOnboarding,
        currentVersionId: current?.id ?? null,
        currentVersion: current?.version ?? null,
        status: documentConsentStatus(docVersions, latest),
        decidedVersion: latest ? (docVersions.find((v) => v.id === latest.documentVersionId)?.version ?? null) : null,
        decidedAt: latest?.decidedAt.toISOString() ?? null,
      };
    });
  }

  /** True when every onboarding-required document with a published version is currently accepted. */
  async requiredConsentsSatisfied(
    patientProfileId: string,
    organizationId: string,
    em?: EntityManager,
  ): Promise<boolean> {
    const statuses = await this.statusForProfile(patientProfileId, organizationId, em);
    return statuses.filter((s) => s.requiredForOnboarding && s.currentVersionId).every((s) => s.status === 'ACCEPTED');
  }

  async history(patientProfileId: string): Promise<DecisionHistoryView[]> {
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT c.id, c.document_id, d.title, v.version, c.decision, c.decided_at, c.capture_method, c.policy_version,
              c.withdrawal_reason, (c.actor_user_id = p.user_id) AS actor_is_patient
         FROM consent_decisions c
         JOIN consent_documents d ON d.id = c.document_id
         JOIN consent_document_versions v ON v.id = c.document_version_id
         JOIN patient_profiles p ON p.id = c.patient_profile_id
        WHERE c.patient_profile_id = $1
        ORDER BY c.decided_at DESC, c.created_at DESC`,
      [patientProfileId],
    );
    return rows.map((r) => ({
      id: r.id as string,
      documentId: r.document_id as string,
      documentTitle: r.title as string,
      version: r.version as number,
      decision: r.decision as ConsentDecision['decision'],
      decidedAt: (r.decided_at as Date).toISOString(),
      captureMethod: r.capture_method as string,
      policyVersion: r.policy_version as string,
      actorIsPatient: r.actor_is_patient as boolean,
      withdrawalReason: (r.withdrawal_reason as string | null) ?? null,
    }));
  }

  /** The signed-in patient's own consent status and history. */
  async mine(
    actor: Actor,
    organizationId?: string,
  ): Promise<{ organizationId: string; documents: ConsentStatusView[]; history: DecisionHistoryView[] }> {
    const orgId = this.access.patientOrganization(actor, organizationId);
    if (!orgId) throw notFound('Patient');
    const profile = await this.access.findOwnProfile(actor, orgId);
    if (!profile) throw notFound('Patient');
    await this.access.authorize(actor, 'consent.records.read', profile.id);
    return {
      organizationId: orgId,
      documents: await this.statusForProfile(profile.id, orgId),
      history: await this.history(profile.id),
    };
  }

  // ------------------------------------------------------------------ withdrawal & staff history

  /** Appends a WITHDRAWN decision for a currently accepted document. Nothing is deleted. */
  async withdraw(actor: Actor, documentId: string, reason?: string): Promise<ConsentStatusView> {
    const document = await this.dataSource.getRepository(ConsentDocument).findOne({ where: { id: documentId } });
    if (!document || !actor.memberships.some((m) => m.organizationId === document.organizationId))
      throw notFound('Consent document');
    await this.authz.authorize(actor, 'consent.decide', {
      organizationId: document.organizationId,
      patientUserId: actor.userId,
      resourceType: 'ConsentDocument',
      resourceId: documentId,
    });
    const profile = await this.access.findOwnProfile(actor, document.organizationId);
    if (!profile) throw notFound('Patient');
    await this.dataSource.transaction(async (em) => {
      await em.query(`SELECT id FROM patient_profiles WHERE id = $1 FOR UPDATE`, [profile.id]);
      const latest = await em.getRepository(ConsentDecision).findOne({
        where: { patientProfileId: profile.id, documentId },
        order: { decidedAt: 'DESC', createdAt: 'DESC' },
      });
      if (latest?.decision !== 'ACCEPTED') {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.INVALID_STATE_TRANSITION,
          'Only an accepted consent can be withdrawn',
        );
      }
      const saved = await em.getRepository(ConsentDecision).save(
        em.getRepository(ConsentDecision).create({
          organizationId: document.organizationId,
          patientProfileId: profile.id,
          documentId,
          documentVersionId: latest.documentVersionId,
          decision: 'WITHDRAWN',
          actorUserId: actor.userId,
          captureMethod: 'PORTAL_SELF_SERVICE',
          policyVersion: latest.policyVersion,
          supersedesDecisionId: latest.id,
          withdrawalReason: reason || null,
        }),
      );
      await this.audit.record(
        {
          action: 'consent.withdrawn',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: document.organizationId,
          resourceType: 'ConsentDecision',
          resourceId: saved.id,
          metadata: { documentType: document.type, supersedes: latest.id, patientProfileId: profile.id },
        },
        em,
      );
      await this.events.emit('consentChanged', em, { patientProfileId: profile.id });
      await this.queueFhirSync(em, profile.id, documentId, document.organizationId);
    });
    return (await this.statusForProfile(profile.id, document.organizationId)).find((s) => s.documentId === documentId)!;
  }

  /** Staff view (coordinators, assigned clinicians) of a patient's consent status and history. */
  async forPatient(
    actor: Actor,
    patientProfileId: string,
  ): Promise<{ documents: ConsentStatusView[]; history: DecisionHistoryView[] }> {
    const ctx = await this.access.authorize(actor, 'consent.records.read', patientProfileId);
    return {
      documents: await this.statusForProfile(patientProfileId, ctx.organizationId),
      history: await this.history(patientProfileId),
    };
  }

  // ------------------------------------------------------------------ document administration

  async adminList(actor: Actor, organizationId: string) {
    await this.authz.authorize(actor, 'consent.documents.manage', {
      organizationId,
      resourceType: 'Organization',
      resourceId: organizationId,
    });
    const documents = await this.dataSource
      .getRepository(ConsentDocument)
      .find({ where: { organizationId }, order: { title: 'ASC' } });
    const versions = documents.length
      ? await this.dataSource
          .getRepository(ConsentDocumentVersion)
          .find({ where: { documentId: In(documents.map((d) => d.id)) }, order: { version: 'DESC' } })
      : [];
    return documents.map((d) => ({
      id: d.id,
      type: d.type,
      title: d.title,
      requiredForOnboarding: d.requiredForOnboarding,
      versions: versions
        .filter((v) => v.documentId === d.id)
        .map((v) => ({
          id: v.id,
          version: v.version,
          status: v.status,
          policyVersion: v.policyVersion,
          materialChange: v.materialChange,
          contentHash: v.contentHash,
          content: v.content,
          publishedAt: v.publishedAt?.toISOString() ?? null,
          createdAt: v.createdAt.toISOString(),
        })),
    }));
  }

  /** Versions of one document (any member of the organization; drafts only for administrators). */
  async versions(actor: Actor, documentId: string) {
    const document = await this.dataSource.getRepository(ConsentDocument).findOne({ where: { id: documentId } });
    if (!document || !actor.memberships.some((m) => m.organizationId === document.organizationId))
      throw notFound('Consent document');
    await this.authz.authorize(actor, 'consent.documents.read', {
      organizationId: document.organizationId,
      resourceType: 'ConsentDocument',
      resourceId: documentId,
    });
    const isAdmin = this.authz.decide(actor, 'consent.documents.manage', {
      organizationId: document.organizationId,
    }).allowed;
    const rows = await this.dataSource
      .getRepository(ConsentDocumentVersion)
      .find({ where: { documentId }, order: { version: 'DESC' } });
    return rows
      .filter((v) => isAdmin || v.status !== 'DRAFT')
      .map((v) => ({
        id: v.id,
        version: v.version,
        status: v.status,
        policyVersion: v.policyVersion,
        materialChange: v.materialChange,
        contentHash: v.contentHash,
        content: v.content,
        publishedAt: v.publishedAt?.toISOString() ?? null,
      }));
  }

  async createDocument(actor: Actor, input: CreateDocumentInput) {
    await this.authz.authorize(actor, 'consent.documents.manage', {
      organizationId: input.organizationId,
      resourceType: 'Organization',
      resourceId: input.organizationId,
    });
    const exists = await this.dataSource
      .getRepository(ConsentDocument)
      .count({ where: { organizationId: input.organizationId, type: input.type } });
    if (exists) throw conflict('A document of this type already exists; create a new version instead');
    const id = await this.dataSource.transaction(async (em) => {
      const doc = await em.getRepository(ConsentDocument).save(
        em.getRepository(ConsentDocument).create({
          organizationId: input.organizationId,
          type: input.type,
          title: input.title,
          requiredForOnboarding: input.requiredForOnboarding,
        }),
      );
      await em.getRepository(ConsentDocumentVersion).insert({
        documentId: doc.id,
        version: 1,
        status: 'DRAFT',
        content: input.content,
        contentHash: sha256(input.content),
        policyVersion: input.policyVersion,
        materialChange: true,
        createdByUserId: actor.userId,
      });
      await this.audit.record(
        {
          action: 'consent.document_created',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: input.organizationId,
          resourceType: 'ConsentDocument',
          resourceId: doc.id,
          metadata: { documentType: input.type },
        },
        em,
      );
      return doc.id;
    });
    return (await this.adminList(actor, input.organizationId)).find((d) => d.id === id)!;
  }

  async createDraft(actor: Actor, documentId: string, input: DraftVersionInput) {
    const document = await this.adminDocument(actor, documentId);
    await this.dataSource.transaction(async (em) => {
      await em.query(`SELECT id FROM consent_documents WHERE id = $1 FOR UPDATE`, [documentId]);
      const drafts = await em.getRepository(ConsentDocumentVersion).count({ where: { documentId, status: 'DRAFT' } });
      if (drafts) throw conflict('A draft version already exists; edit or publish it first');
      const [{ max }] = await em.query(
        `SELECT COALESCE(max(version), 0)::int AS max FROM consent_document_versions WHERE document_id = $1`,
        [documentId],
      );
      await em.getRepository(ConsentDocumentVersion).insert({
        documentId,
        version: max + 1,
        status: 'DRAFT',
        content: input.content,
        contentHash: sha256(input.content),
        policyVersion: input.policyVersion,
        materialChange: input.materialChange,
        createdByUserId: actor.userId,
      });
      await this.audit.record(
        {
          action: 'consent.version_drafted',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: document.organizationId,
          resourceType: 'ConsentDocument',
          resourceId: documentId,
          metadata: { version: max + 1 },
        },
        em,
      );
    });
    return this.versions(actor, documentId);
  }

  async editDraft(actor: Actor, versionId: string, input: Partial<DraftVersionInput>) {
    const version = await this.dataSource.getRepository(ConsentDocumentVersion).findOne({ where: { id: versionId } });
    if (!version) throw notFound('Consent document version');
    const document = await this.adminDocument(actor, version.documentId);
    if (version.status !== 'DRAFT')
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.INVALID_STATE_TRANSITION,
        'Published versions cannot be edited; create a new version',
      );
    await this.dataSource.getRepository(ConsentDocumentVersion).update(
      { id: versionId, status: 'DRAFT' },
      {
        ...(input.content !== undefined ? { content: input.content, contentHash: sha256(input.content) } : {}),
        ...(input.policyVersion !== undefined ? { policyVersion: input.policyVersion } : {}),
        ...(input.materialChange !== undefined ? { materialChange: input.materialChange } : {}),
      },
    );
    await this.audit.record({
      action: 'consent.version_edited',
      outcome: 'SUCCESS',
      actorUserId: actor.userId,
      organizationId: document.organizationId,
      resourceType: 'ConsentDocument',
      resourceId: document.id,
      metadata: { version: version.version },
    });
    return this.versions(actor, document.id);
  }

  /** Publishes a draft and retires the current version, atomically. Re-evaluates onboarding cases waiting on consent. */
  async publish(actor: Actor, versionId: string) {
    const version = await this.dataSource.getRepository(ConsentDocumentVersion).findOne({ where: { id: versionId } });
    if (!version) throw notFound('Consent document version');
    const document = await this.adminDocument(actor, version.documentId);
    await this.dataSource.transaction(async (em) => {
      await em.query(`SELECT id FROM consent_documents WHERE id = $1 FOR UPDATE`, [document.id]);
      const fresh = await em.getRepository(ConsentDocumentVersion).findOneByOrFail({ id: versionId });
      if (fresh.status !== 'DRAFT')
        throw new AppException(HttpStatus.CONFLICT, ErrorCode.INVALID_STATE_TRANSITION, 'Only drafts can be published');
      await em.query(
        `UPDATE consent_document_versions SET status = 'RETIRED', updated_at = now() WHERE document_id = $1 AND status = 'PUBLISHED'`,
        [document.id],
      );
      await em.getRepository(ConsentDocumentVersion).update(
        { id: versionId },
        {
          status: 'PUBLISHED',
          publishedAt: new Date(),
          publishedByUserId: actor.userId,
          contentHash: sha256(fresh.content),
        },
      );
      await this.audit.record(
        {
          action: 'consent.version_published',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: document.organizationId,
          resourceType: 'ConsentDocument',
          resourceId: document.id,
          metadata: { version: fresh.version, materialChange: fresh.materialChange },
        },
        em,
      );
      await this.events.emit('consentDocumentPublished', em, {
        organizationId: document.organizationId,
        documentId: document.id,
      });
      if (fresh.materialChange) {
        // Patients whose latest decision accepted an earlier version must review the new one.
        const affected: Array<{ user_id: string }> = await em.query(
          `SELECT DISTINCT p.user_id FROM patient_profiles p
             JOIN LATERAL (SELECT decision FROM consent_decisions c WHERE c.patient_profile_id = p.id AND c.document_id = $1
                            ORDER BY c.decided_at DESC, c.created_at DESC LIMIT 1) last ON true
            WHERE p.user_id IS NOT NULL AND last.decision = 'ACCEPTED'`,
          [document.id],
        );
        for (const a of affected) {
          await this.notifications.notify(em, {
            userId: a.user_id,
            organizationId: document.organizationId,
            kind: 'consent.reconsent_required',
            title: 'Please review an updated document',
            message: 'A consent document you agreed to has been updated. Please review it.',
            link: '/patient/consent',
            email: true,
          });
        }
      }
    });
    return this.versions(actor, document.id);
  }

  private async adminDocument(actor: Actor, documentId: string): Promise<ConsentDocument> {
    const document = await this.dataSource.getRepository(ConsentDocument).findOne({ where: { id: documentId } });
    if (!document || !actor.memberships.some((m) => m.organizationId === document.organizationId))
      throw notFound('Consent document');
    await this.authz.authorize(actor, 'consent.documents.manage', {
      organizationId: document.organizationId,
      resourceType: 'ConsentDocument',
      resourceId: documentId,
    });
    return document;
  }

  private queueFhirSync(em: EntityManager, patientProfileId: string, documentId: string, organizationId: string) {
    return this.outbox.enqueue(em, {
      type: FHIR_CONSENT_SYNC,
      aggregateType: 'PatientProfile',
      aggregateId: patientProfileId,
      organizationId,
      payload: { documentId },
      idempotencyKey: `${FHIR_CONSENT_SYNC}:${patientProfileId}:${documentId}`,
    });
  }
}

export const FHIR_CONSENT_SYNC = 'fhir.consent.sync';

const sha256 = (content: string) => createHash('sha256').update(content, 'utf8').digest('hex');
