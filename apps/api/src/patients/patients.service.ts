import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import type { Actor } from '../authorization/roles';
import { conflict, notFound } from '../common/http/app-exception';
import type { Page } from '../common/validation/common.schemas';
import { FhirResourceLink } from '../medplum/entities/fhir-resource-link.entity';
import { FhirIntegrationError } from '../medplum/fhir-errors';
import { FhirPatientService } from '../medplum/resources/fhir-patient.service';
import { OnboardingCase } from '../onboarding/entities/onboarding-case.entity';
import { PatientProfile } from './entities/patient-profile.entity';
import { PatientAccessService } from './patient-access.service';
import type { DirectoryQuery, SelfServiceUpdate } from './patients.schemas';

export interface DirectoryItem {
  id: string;
  displayName: string;
  email: string;
  status: string;
  onboardingStatus: string | null;
  updatedAt: string;
  careTeam: Array<{ fullName: string; responsibility: string }>;
}

export interface Demographics {
  givenName?: string;
  familyName?: string;
  birthDate?: string;
  administrativeGender?: string;
  phone?: string;
  email?: string;
  preferredLanguage?: string;
}

export interface PatientProfileView {
  id: string;
  organizationId: string;
  displayName: string;
  email: string;
  status: string;
  communicationPreference: string | null;
  onboarding: { caseId: string; status: string } | null;
  demographics: Demographics | null;
  demographicsSource: 'fhir' | 'onboarding' | null;
  fhir: {
    status: 'NOT_CREATED' | 'PENDING' | 'SYNCED' | 'FAILED' | 'UNAVAILABLE';
    errorClass: string | null;
    patientId: string | null;
  };
  access: string;
}

@Injectable()
export class PatientsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authz: AuthorizationService,
    private readonly access: PatientAccessService,
    private readonly fhirPatients: FhirPatientService,
    private readonly audit: AuditService,
  ) {}

  async directory(actor: Actor, q: DirectoryQuery): Promise<Page<DirectoryItem>> {
    const decision = await this.authz.authorize(actor, 'patient.directory.read', {
      organizationId: q.organizationId,
      // Directory visibility for clinicians is narrowed per row below; allow the role check to pass here.
      careTeamUserIds: [actor.userId],
      resourceType: 'Organization',
      resourceId: q.organizationId,
    });
    const careTeamOnly = !decision.reason.endsWith(':organization');
    const params: unknown[] = [q.organizationId];
    const where: string[] = ['p.organization_id = $1'];
    if (careTeamOnly) {
      params.push(actor.userId);
      where.push(
        `EXISTS (SELECT 1 FROM care_team_assignments a WHERE a.patient_profile_id = p.id AND a.member_user_id = $${params.length} AND a.ended_at IS NULL)`,
      );
    }
    if (q.search) {
      params.push(`%${q.search.replace(/[%_\\]/g, '\\$&')}%`);
      where.push(`(p.display_name ILIKE $${params.length} OR p.contact_email ILIKE $${params.length})`);
    }
    if (q.status) {
      params.push(q.status);
      where.push(`p.status = $${params.length}`);
    }
    if (q.onboardingStatus) {
      params.push(q.onboardingStatus);
      where.push(`c.status = $${params.length}`);
    }
    const from = `FROM patient_profiles p LEFT JOIN onboarding_cases c ON c.patient_profile_id = p.id WHERE ${where.join(' AND ')}`;
    const [{ total }] = await this.dataSource.query(`SELECT count(*)::int AS total ${from}`, params);
    const order = q.sort === 'name' ? 'lower(p.display_name) ASC, p.id' : 'p.updated_at DESC, p.id';
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT p.id, p.display_name, p.contact_email, p.status, c.status AS onboarding_status, p.updated_at ${from}
        ORDER BY ${order} LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`,
      params,
    );
    const ids = rows.map((r) => r.id as string);
    const team: Array<Record<string, string>> = ids.length
      ? await this.dataSource.query(
          `SELECT a.patient_profile_id, u.full_name, a.responsibility FROM care_team_assignments a JOIN users u ON u.id = a.member_user_id
            WHERE a.patient_profile_id = ANY($1) AND a.ended_at IS NULL ORDER BY a.started_at`,
          [ids],
        )
      : [];
    return {
      items: rows.map((r) => ({
        id: r.id as string,
        displayName: r.display_name as string,
        email: r.contact_email as string,
        status: r.status as string,
        onboardingStatus: (r.onboarding_status as string | null) ?? null,
        updatedAt: (r.updated_at as Date).toISOString(),
        careTeam: team
          .filter((t) => t.patient_profile_id === r.id)
          .map((t) => ({ fullName: t.full_name, responsibility: t.responsibility })),
      })),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  async profile(actor: Actor, patientProfileId: string): Promise<PatientProfileView> {
    const ctx = await this.access.authorize(actor, 'patient.profile.read', patientProfileId);
    const view = await this.buildView(ctx.profile, ctx.decision.reason);
    await this.audit.record({
      action: 'patient.viewed',
      outcome: 'SUCCESS',
      actorUserId: actor.userId,
      organizationId: ctx.organizationId,
      resourceType: 'PatientProfile',
      resourceId: patientProfileId,
      policyDecision: ctx.decision.reason,
    });
    return view;
  }

  async ownProfileId(actor: Actor, organizationId?: string): Promise<string> {
    const orgId = this.access.patientOrganization(actor, organizationId);
    const profile = orgId ? await this.access.findOwnProfile(actor, orgId) : null;
    if (!profile) throw notFound('Patient');
    return profile.id;
  }

  /** Patient self-service: only phone, language (FHIR) and communication preference (application data). */
  async updateOwn(
    actor: Actor,
    organizationId: string | undefined,
    input: SelfServiceUpdate,
  ): Promise<PatientProfileView> {
    const id = await this.ownProfileId(actor, organizationId);
    const ctx = await this.access.authorize(actor, 'patient.profile.update', id);
    if (input.phone || input.preferredLanguage) {
      const link = await this.dataSource
        .getRepository(FhirResourceLink)
        .findOne({ where: { localType: 'PatientProfile', localId: id, resourceType: 'Patient' } });
      if (link?.syncStatus !== 'SYNCED' || !link.fhirId || !link.versionId) {
        throw conflict('Your medical record is not available for updates yet. Please try again later.');
      }
      const current = await this.fhirPatients.read(link.fhirId, ctx.organizationId);
      const updated = await this.fhirPatients.update(
        link.fhirId,
        link.versionId,
        {
          ...current,
          phone: input.phone ?? current.phone,
          preferredLanguage: input.preferredLanguage ?? current.preferredLanguage,
        },
        ctx.organizationId,
      );
      await this.dataSource
        .getRepository(FhirResourceLink)
        .update({ id: link.id }, { versionId: updated.versionId, lastSyncedAt: new Date() });
    }
    if (input.communicationPreference) {
      await this.dataSource
        .getRepository(PatientProfile)
        .update({ id }, { communicationPreference: input.communicationPreference });
    }
    await this.audit.record({
      action: 'patient.updated',
      outcome: 'SUCCESS',
      actorUserId: actor.userId,
      organizationId: ctx.organizationId,
      resourceType: 'PatientProfile',
      resourceId: id,
      metadata: { fields: Object.keys(input).join(',') },
    });
    const profile = await this.dataSource.getRepository(PatientProfile).findOneByOrFail({ id });
    return this.buildView(profile, ctx.decision.reason);
  }

  async activity(actor: Actor, patientProfileId: string, page: number, pageSize: number) {
    const ctx = await this.access.authorize(actor, 'patient.activity.read', patientProfileId);
    const caseRow = await this.dataSource.getRepository(OnboardingCase).findOne({ where: { patientProfileId } });
    const ids = [patientProfileId, ...(caseRow ? [caseRow.id] : [])];
    const params = [ctx.organizationId, ids, patientProfileId];
    const where = `e.organization_id = $1 AND (e.resource_id = ANY($2) OR e.metadata->>'patientProfileId' = $3)`;
    const [{ total }] = await this.dataSource.query(
      `SELECT count(*)::int AS total FROM audit_events e WHERE ${where}`,
      params,
    );
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT e.id, e.occurred_at, e.action, e.outcome, e.resource_type,
              (SELECT string_agg(DISTINCT m.role, ',') FROM organization_memberships m WHERE m.user_id = e.actor_user_id AND m.organization_id = e.organization_id) AS actor_roles
         FROM audit_events e WHERE ${where} ORDER BY e.occurred_at DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
      params,
    );
    return {
      items: rows.map((r) => ({
        id: r.id as string,
        occurredAt: (r.occurred_at as Date).toISOString(),
        action: r.action as string,
        outcome: r.outcome as string,
        resourceType: r.resource_type as string,
        actorRoles: ((r.actor_roles as string | null) ?? 'SYSTEM').split(','),
      })),
      total,
      page,
      pageSize,
    };
  }

  private async buildView(profile: PatientProfile, access: string): Promise<PatientProfileView> {
    const [kase, link] = await Promise.all([
      this.dataSource.getRepository(OnboardingCase).findOne({ where: { patientProfileId: profile.id } }),
      this.dataSource
        .getRepository(FhirResourceLink)
        .findOne({ where: { localType: 'PatientProfile', localId: profile.id, resourceType: 'Patient' } }),
    ]);
    let demographics: Demographics | null = null;
    let source: PatientProfileView['demographicsSource'] = null;
    let fhir: PatientProfileView['fhir'] = {
      status: link?.syncStatus ?? 'NOT_CREATED',
      errorClass: link?.lastErrorClass ?? null,
      patientId: link?.fhirId ?? null,
    };
    if (link?.syncStatus === 'SYNCED' && link.fhirId) {
      try {
        const { id: _id, versionId: _v, ...rest } = await this.fhirPatients.read(link.fhirId, profile.organizationId);
        demographics = rest;
        source = 'fhir';
      } catch (err) {
        fhir = {
          ...fhir,
          status: 'UNAVAILABLE',
          errorClass: err instanceof FhirIntegrationError ? err.errorClass : 'unknown',
        };
      }
    } else if (kase?.draft) {
      demographics = { ...kase.draft, email: profile.contactEmail };
      source = 'onboarding';
    }
    return {
      id: profile.id,
      organizationId: profile.organizationId,
      displayName: profile.displayName,
      email: profile.contactEmail,
      status: profile.status,
      communicationPreference: profile.communicationPreference,
      onboarding: kase ? { caseId: kase.id, status: kase.status } : null,
      demographics,
      demographicsSource: source,
      fhir,
      access,
    };
  }
}
