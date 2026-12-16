import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import type { Actor } from '../authorization/roles';
import { AppException, conflict, forbidden, notFound } from '../common/http/app-exception';
import { ErrorCode } from '../common/http/error-codes';
import type { Page } from '../common/validation/common.schemas';
import { AppConfigService } from '../config/app-config.service';
import { AuthService } from '../identity/auth.service';
import { CURRENT_TERMS_VERSION } from '../identity/auth.schemas';
import { PasswordHasher } from '../identity/crypto/password-hasher.service';
import { SecretTokenService } from '../identity/crypto/secret-token.service';
import { User } from '../identity/entities/user.entity';
import '../identity/session/session.types';
import { EmailService } from '../notifications/email.service';
import { EmailTemplates } from '../notifications/templates/email-templates';
import { Organization } from '../organizations/entities/organization.entity';
import { OrganizationMembership } from '../organizations/entities/organization-membership.entity';
import { PatientProfile } from '../patients/entities/patient-profile.entity';
import { OnboardingCase } from './entities/onboarding-case.entity';
import { PatientInvitation } from './entities/patient-invitation.entity';
import type { AcceptInvitationInput, CreateInvitationInput, ListInvitationsQuery } from './onboarding.schemas';
import { OnboardingService } from './onboarding.service';

export const INVITATION_TTL_HOURS = 72;
const TOKEN_CONTEXT = 'patient-invitation';

export interface InvitationView {
  id: string;
  patientProfileId: string;
  caseId: string | null;
  patientName: string;
  email: string;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED' | 'SUPERSEDED';
  deliveryStatus: PatientInvitation['deliveryStatus'];
  expiresAt: string;
  createdAt: string;
}

const invitationInvalid = () =>
  new AppException(
    HttpStatus.BAD_REQUEST,
    ErrorCode.INVITATION_INVALID,
    'This invitation link is invalid, expired or already used',
  );

const maskEmail = (email: string) =>
  email.replace(/^(.).*(@.*)$/, (_m, first: string, domain: string) => `${first}•••${domain}`);

function invitationStatus(i: PatientInvitation): InvitationView['status'] {
  if (i.acceptedAt) return 'ACCEPTED';
  if (i.revokedAt) return 'REVOKED';
  if (i.supersededAt) return 'SUPERSEDED';
  if (i.expiresAt <= new Date()) return 'EXPIRED';
  return 'PENDING';
}

@Injectable()
export class InvitationsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authz: AuthorizationService,
    private readonly secrets: SecretTokenService,
    private readonly hasher: PasswordHasher,
    private readonly auth: AuthService,
    private readonly onboarding: OnboardingService,
    private readonly email: EmailService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {}

  async create(actor: Actor, input: CreateInvitationInput): Promise<InvitationView> {
    await this.authz.authorize(actor, 'invitation.create', {
      organizationId: input.organizationId,
      resourceType: 'Organization',
      resourceId: input.organizationId,
    });
    const existing: Array<{ id: string }> = await this.dataSource.query(
      `SELECT p.id FROM patient_profiles p JOIN onboarding_cases c ON c.patient_profile_id = p.id
        WHERE p.organization_id = $1 AND p.contact_email = $2 AND c.status NOT IN ('REJECTED','CANCELLED')`,
      [input.organizationId, input.email],
    );
    if (existing.length) throw conflict('This person already has an invitation or patient record in the organization');

    const token = this.secrets.generateToken();
    const invitation = await this.dataSource.transaction(async (em) => {
      const profile = await em.getRepository(PatientProfile).save(
        em.getRepository(PatientProfile).create({
          organizationId: input.organizationId,
          displayName: `${input.givenName} ${input.familyName}`,
          contactEmail: input.email,
          status: 'ONBOARDING',
        }),
      );
      const kase = await em.getRepository(OnboardingCase).save(
        em.getRepository(OnboardingCase).create({
          organizationId: input.organizationId,
          patientProfileId: profile.id,
          status: 'INVITED',
          draft: { givenName: input.givenName, familyName: input.familyName },
        }),
      );
      await this.onboarding.recordCreation(em, kase, actor.userId);
      const inv = await em.getRepository(PatientInvitation).save(
        em.getRepository(PatientInvitation).create({
          organizationId: input.organizationId,
          patientProfileId: profile.id,
          email: input.email,
          tokenHash: this.secrets.hash(token, TOKEN_CONTEXT),
          expiresAt: new Date(Date.now() + INVITATION_TTL_HOURS * 3_600_000),
          invitedByUserId: actor.userId,
        }),
      );
      await this.audit.record(
        {
          action: 'invitation.created',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: input.organizationId,
          resourceType: 'PatientInvitation',
          resourceId: inv.id,
          metadata: { patientProfileId: profile.id },
        },
        em,
      );
      return inv;
    });
    await this.deliver(invitation, token);
    return this.view(invitation.id);
  }

  async list(actor: Actor, q: ListInvitationsQuery): Promise<Page<InvitationView>> {
    await this.authz.authorize(actor, 'invitation.read', {
      organizationId: q.organizationId,
      resourceType: 'Organization',
      resourceId: q.organizationId,
    });
    const [rows, total] = await this.dataSource.getRepository(PatientInvitation).findAndCount({
      where: { organizationId: q.organizationId },
      order: { createdAt: 'DESC' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    });
    return { items: await Promise.all(rows.map((r) => this.view(r.id))), total, page: q.page, pageSize: q.pageSize };
  }

  async get(actor: Actor, id: string): Promise<InvitationView> {
    const inv = await this.forStaff(actor, id, 'invitation.read');
    return this.view(inv.id);
  }

  /** Issues a fresh token and supersedes the previous one. Only while the patient has not accepted yet. */
  async resend(actor: Actor, id: string): Promise<InvitationView> {
    const previous = await this.forStaff(actor, id, 'invitation.create');
    const kase = await this.dataSource
      .getRepository(OnboardingCase)
      .findOne({ where: { patientProfileId: previous.patientProfileId } });
    if (previous.acceptedAt || kase?.status !== 'INVITED') throw conflict('This invitation can no longer be resent');
    const token = this.secrets.generateToken();
    const invitation = await this.dataSource.transaction(async (em) => {
      await em.query(
        `UPDATE patient_invitations SET superseded_at = now() WHERE patient_profile_id = $1 AND accepted_at IS NULL AND superseded_at IS NULL`,
        [previous.patientProfileId],
      );
      const inv = await em.getRepository(PatientInvitation).save(
        em.getRepository(PatientInvitation).create({
          organizationId: previous.organizationId,
          patientProfileId: previous.patientProfileId,
          email: previous.email,
          tokenHash: this.secrets.hash(token, TOKEN_CONTEXT),
          expiresAt: new Date(Date.now() + INVITATION_TTL_HOURS * 3_600_000),
          invitedByUserId: actor.userId,
        }),
      );
      await this.audit.record(
        {
          action: 'invitation.resent',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: inv.organizationId,
          resourceType: 'PatientInvitation',
          resourceId: inv.id,
          metadata: { supersedes: previous.id },
        },
        em,
      );
      return inv;
    });
    await this.deliver(invitation, token);
    return this.view(invitation.id);
  }

  async revoke(actor: Actor, id: string): Promise<InvitationView> {
    const inv = await this.forStaff(actor, id, 'invitation.create');
    if (inv.acceptedAt) throw conflict('An accepted invitation cannot be revoked');
    await this.dataSource.transaction(async (em) => {
      await em.getRepository(PatientInvitation).update({ id }, { revokedAt: new Date() });
      await this.audit.record(
        {
          action: 'invitation.revoked',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: inv.organizationId,
          resourceType: 'PatientInvitation',
          resourceId: id,
        },
        em,
      );
    });
    return this.view(id);
  }

  /** Public: validates the token first; only then reveals the organization name and invited first name. */
  async inspect(
    token: string,
    req: Request,
  ): Promise<{
    organizationName: string;
    givenName: string;
    email: string;
    accountExists: boolean;
    signedInAsInvitee: boolean;
  }> {
    const inv = await this.findUsable(token);
    const [org, kase, user] = await Promise.all([
      this.dataSource.getRepository(Organization).findOneByOrFail({ id: inv.organizationId }),
      this.dataSource.getRepository(OnboardingCase).findOneByOrFail({ patientProfileId: inv.patientProfileId }),
      this.dataSource.getRepository(User).findOne({ where: { email: inv.email } }),
    ]);
    return {
      organizationName: org.name,
      givenName: kase.draft?.givenName ?? '',
      email: maskEmail(inv.email),
      accountExists: Boolean(user),
      signedInAsInvitee: Boolean(user && req.session?.userId === user.id),
    };
  }

  /**
   * Public: accepts an invitation. Creates a pending account for the invited email, or links the signed-in account
   * with that email. Grants the PATIENT role in the inviting organization only.
   */
  async accept(
    input: AcceptInvitationInput,
    req: Request,
  ): Promise<{ status: string; requiresEmailVerification: boolean; email: string }> {
    const inv = await this.findUsable(input.token);
    const existing = await this.dataSource.getRepository(User).findOne({ where: { email: inv.email } });
    const sessionUserId = req.session?.userId;

    if (sessionUserId && (!existing || existing.id !== sessionUserId)) {
      await this.audit.record({
        action: 'invitation.accepted',
        outcome: 'DENIED',
        actorUserId: sessionUserId,
        organizationId: inv.organizationId,
        resourceType: 'PatientInvitation',
        resourceId: inv.id,
        policyDecision: 'deny:email-mismatch',
      });
      throw forbidden('This invitation was sent to a different email address');
    }
    if (existing && !sessionUserId) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'An account already exists for this email. Sign in, then open the invitation link again.',
      );
    }
    if (existing && existing.status === 'DISABLED') throw forbidden();
    if (!existing && (!input.password || input.acceptTerms !== true)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.VALIDATION_FAILED,
        'A password and acceptance of the terms are required',
        [
          ...(!input.password ? [{ path: 'password', issue: 'any.required' }] : []),
          ...(input.acceptTerms !== true ? [{ path: 'acceptTerms', issue: 'any.required' }] : []),
        ],
      );
    }
    const passwordHash = existing ? null : await this.hasher.hash(input.password!);

    const result = await this.dataSource.transaction(async (em) => {
      const [, accepted] = await em.query(
        `UPDATE patient_invitations SET accepted_at = now()
          WHERE id = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND superseded_at IS NULL AND expires_at > now()`,
        [inv.id],
      );
      if (accepted !== 1) throw invitationInvalid();
      const kase = await em
        .getRepository(OnboardingCase)
        .findOne({ where: { patientProfileId: inv.patientProfileId }, lock: { mode: 'pessimistic_write' } });
      if (!kase || kase.status !== 'INVITED') throw invitationInvalid();

      const user =
        existing ??
        (await em.getRepository(User).save(
          em.getRepository(User).create({
            email: inv.email,
            fullName: [kase.draft?.givenName, kase.draft?.familyName].filter(Boolean).join(' ') || inv.email,
            passwordHash: passwordHash!,
            status: 'PENDING_VERIFICATION',
            termsVersion: CURRENT_TERMS_VERSION,
            termsAcceptedAt: new Date(),
            passwordChangedAt: new Date(),
          }),
        ));
      await em
        .createQueryBuilder()
        .insert()
        .into(OrganizationMembership)
        .values({
          userId: user.id,
          organizationId: inv.organizationId,
          role: 'PATIENT',
          grantedByUserId: inv.invitedByUserId,
        })
        .orIgnore()
        .execute();
      await em.getRepository(PatientProfile).update({ id: inv.patientProfileId }, { userId: user.id });
      await this.onboarding.transition(em, kase, 'EMAIL_PENDING', 'PATIENT', user.id, 'Invitation accepted');
      if (user.status === 'ACTIVE' && user.emailVerifiedAt) await this.onboarding.advanceVerified(em, kase);
      await this.audit.record(
        {
          action: 'invitation.accepted',
          outcome: 'SUCCESS',
          actorUserId: user.id,
          organizationId: inv.organizationId,
          resourceType: 'PatientInvitation',
          resourceId: inv.id,
          metadata: { newAccount: !existing },
        },
        em,
      );
      return { user, status: kase.status };
    });

    if (!existing) await this.auth.issueVerificationCode(result.user);
    // The caller proved control of this address by holding the emailed token; returned so the client can verify it.
    return { status: result.status, requiresEmailVerification: !existing, email: inv.email };
  }

  // ------------------------------------------------------------------ helpers

  private async findUsable(token: string): Promise<PatientInvitation> {
    const inv = await this.dataSource
      .getRepository(PatientInvitation)
      .createQueryBuilder('i')
      .where('i.token_hash = :hash', { hash: this.secrets.hash(token, TOKEN_CONTEXT) })
      .andWhere('i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.superseded_at IS NULL AND i.expires_at > now()')
      .getOne();
    if (!inv) {
      await this.audit.recordSafely({ action: 'invitation.token_rejected', outcome: 'FAILURE' });
      throw invitationInvalid();
    }
    return inv;
  }

  private async forStaff(
    actor: Actor,
    id: string,
    action: 'invitation.read' | 'invitation.create',
  ): Promise<PatientInvitation> {
    const inv = await this.dataSource.getRepository(PatientInvitation).findOne({ where: { id } });
    if (!inv || !actor.memberships.some((m) => m.organizationId === inv.organizationId)) throw notFound('Invitation');
    await this.authz.authorize(actor, action, {
      organizationId: inv.organizationId,
      resourceType: 'PatientInvitation',
      resourceId: id,
    });
    return inv;
  }

  /** The token exists only here and in the email; delivery cannot be queued for retry, so staff can resend. */
  private async deliver(invitation: PatientInvitation, token: string): Promise<void> {
    const org = await this.dataSource.getRepository(Organization).findOneByOrFail({ id: invitation.organizationId });
    const url = `${this.config.get('FRONTEND_URL')}/invitations/accept#token=${token}`;
    const outcome = await this.email.sendNow(
      { to: invitation.email, ...EmailTemplates.invitation(url, org.name, INVITATION_TTL_HOURS) },
      'invitation',
    );
    await this.dataSource.getRepository(PatientInvitation).update(
      { id: invitation.id },
      {
        deliveryStatus: outcome.status === 'SENT' ? 'SENT' : 'FAILED',
        deliveryErrorClass: outcome.errorClass ?? null,
      },
    );
  }

  private async view(id: string): Promise<InvitationView> {
    const inv = await this.dataSource.getRepository(PatientInvitation).findOneByOrFail({ id });
    const [profile, kase] = await Promise.all([
      this.dataSource.getRepository(PatientProfile).findOneByOrFail({ id: inv.patientProfileId }),
      this.dataSource.getRepository(OnboardingCase).findOne({ where: { patientProfileId: inv.patientProfileId } }),
    ]);
    return {
      id: inv.id,
      patientProfileId: inv.patientProfileId,
      caseId: kase?.id ?? null,
      patientName: profile.displayName,
      email: inv.email,
      status: invitationStatus(inv),
      deliveryStatus: inv.deliveryStatus,
      expiresAt: inv.expiresAt.toISOString(),
      createdAt: inv.createdAt.toISOString(),
    };
  }
}
