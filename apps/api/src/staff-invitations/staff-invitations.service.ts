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
import { StaffInvitation, type InvitableStaffRole } from './entities/staff-invitation.entity';
import type {
  AcceptStaffInvitationInput,
  CreateStaffInvitationInput,
  ListStaffInvitationsQuery,
} from './staff-invitations.schemas';

export const STAFF_INVITATION_TTL_HOURS = 72;
const TOKEN_CONTEXT = 'staff-invitation';

export interface StaffInvitationView {
  id: string;
  role: InvitableStaffRole;
  name: string;
  email: string;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED' | 'SUPERSEDED';
  deliveryStatus: StaffInvitation['deliveryStatus'];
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

function invitationStatus(i: StaffInvitation): StaffInvitationView['status'] {
  if (i.acceptedAt) return 'ACCEPTED';
  if (i.revokedAt) return 'REVOKED';
  if (i.supersededAt) return 'SUPERSEDED';
  if (i.expiresAt <= new Date()) return 'EXPIRED';
  return 'PENDING';
}

const toView = (i: StaffInvitation): StaffInvitationView => ({
  id: i.id,
  role: i.role,
  name: `${i.givenName} ${i.familyName}`,
  email: i.email,
  status: invitationStatus(i),
  deliveryStatus: i.deliveryStatus,
  expiresAt: i.expiresAt.toISOString(),
  createdAt: i.createdAt.toISOString(),
});

/**
 * Emailed invitations that grant a staff role (CLINICIAN) in the inviting organization. Unlike patient invitations
 * there is no onboarding case: accepting creates (or links) the account and grants the role directly.
 */
@Injectable()
export class StaffInvitationsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authz: AuthorizationService,
    private readonly secrets: SecretTokenService,
    private readonly hasher: PasswordHasher,
    private readonly auth: AuthService,
    private readonly email: EmailService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {}

  async create(actor: Actor, input: CreateStaffInvitationInput): Promise<StaffInvitationView> {
    await this.authz.authorize(actor, 'staffInvitation.create', {
      organizationId: input.organizationId,
      resourceType: 'Organization',
      resourceId: input.organizationId,
    });
    await this.assertNotAlreadyMember(input.organizationId, input.email, input.role);
    const [{ open }]: Array<{ open: number }> = await this.dataSource.query(
      `SELECT count(*)::int AS open FROM staff_invitations
        WHERE organization_id = $1 AND email = $2 AND accepted_at IS NULL AND revoked_at IS NULL
          AND superseded_at IS NULL AND expires_at > now()`,
      [input.organizationId, input.email],
    );
    if (open) throw conflict('This person already has a pending invitation. Resend it instead.');

    const token = this.secrets.generateToken();
    const invitation = await this.dataSource.transaction(async (em) => {
      const inv = await em.getRepository(StaffInvitation).save(
        em.getRepository(StaffInvitation).create({
          organizationId: input.organizationId,
          role: input.role,
          email: input.email,
          givenName: input.givenName,
          familyName: input.familyName,
          tokenHash: this.secrets.hash(token, TOKEN_CONTEXT),
          expiresAt: new Date(Date.now() + STAFF_INVITATION_TTL_HOURS * 3_600_000),
          invitedByUserId: actor.userId,
        }),
      );
      await this.audit.record(
        {
          action: 'staff_invitation.created',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: input.organizationId,
          resourceType: 'StaffInvitation',
          resourceId: inv.id,
          metadata: { role: input.role },
        },
        em,
      );
      return inv;
    });
    await this.deliver(invitation, token);
    return this.view(invitation.id);
  }

  async list(actor: Actor, q: ListStaffInvitationsQuery): Promise<Page<StaffInvitationView>> {
    await this.authz.authorize(actor, 'staffInvitation.read', {
      organizationId: q.organizationId,
      resourceType: 'Organization',
      resourceId: q.organizationId,
    });
    const [rows, total] = await this.dataSource.getRepository(StaffInvitation).findAndCount({
      where: { organizationId: q.organizationId },
      order: { createdAt: 'DESC' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    });
    return { items: rows.map(toView), total, page: q.page, pageSize: q.pageSize };
  }

  async get(actor: Actor, id: string): Promise<StaffInvitationView> {
    return toView(await this.forStaff(actor, id, 'staffInvitation.read'));
  }

  /** Issues a fresh token and supersedes every open invitation for the same person. */
  async resend(actor: Actor, id: string): Promise<StaffInvitationView> {
    const previous = await this.forStaff(actor, id, 'staffInvitation.create');
    if (previous.acceptedAt) throw conflict('This invitation was already accepted');
    await this.assertNotAlreadyMember(previous.organizationId, previous.email, previous.role);
    const token = this.secrets.generateToken();
    const invitation = await this.dataSource.transaction(async (em) => {
      await em.query(
        `UPDATE staff_invitations SET superseded_at = now()
          WHERE organization_id = $1 AND email = $2 AND accepted_at IS NULL AND superseded_at IS NULL`,
        [previous.organizationId, previous.email],
      );
      const inv = await em.getRepository(StaffInvitation).save(
        em.getRepository(StaffInvitation).create({
          organizationId: previous.organizationId,
          role: previous.role,
          email: previous.email,
          givenName: previous.givenName,
          familyName: previous.familyName,
          tokenHash: this.secrets.hash(token, TOKEN_CONTEXT),
          expiresAt: new Date(Date.now() + STAFF_INVITATION_TTL_HOURS * 3_600_000),
          invitedByUserId: actor.userId,
        }),
      );
      await this.audit.record(
        {
          action: 'staff_invitation.resent',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: inv.organizationId,
          resourceType: 'StaffInvitation',
          resourceId: inv.id,
          metadata: { supersedes: previous.id, role: inv.role },
        },
        em,
      );
      return inv;
    });
    await this.deliver(invitation, token);
    return this.view(invitation.id);
  }

  async revoke(actor: Actor, id: string): Promise<StaffInvitationView> {
    const inv = await this.forStaff(actor, id, 'staffInvitation.create');
    if (inv.acceptedAt) throw conflict('An accepted invitation cannot be revoked');
    if (inv.revokedAt) return toView(inv);
    await this.dataSource.transaction(async (em) => {
      await em.getRepository(StaffInvitation).update({ id }, { revokedAt: new Date() });
      await this.audit.record(
        {
          action: 'staff_invitation.revoked',
          outcome: 'SUCCESS',
          actorUserId: actor.userId,
          organizationId: inv.organizationId,
          resourceType: 'StaffInvitation',
          resourceId: id,
        },
        em,
      );
    });
    return this.view(id);
  }

  /** Public: validates the token first; only then reveals the organization, role and invited first name. */
  async inspect(
    token: string,
    req: Request,
  ): Promise<{
    organizationName: string;
    givenName: string;
    role: InvitableStaffRole;
    email: string;
    accountExists: boolean;
    signedInAsInvitee: boolean;
  }> {
    const inv = await this.findUsable(token);
    const [org, user] = await Promise.all([
      this.dataSource.getRepository(Organization).findOneByOrFail({ id: inv.organizationId }),
      this.dataSource.getRepository(User).findOne({ where: { email: inv.email } }),
    ]);
    return {
      organizationName: org.name,
      givenName: inv.givenName,
      role: inv.role,
      email: maskEmail(inv.email),
      accountExists: Boolean(user),
      signedInAsInvitee: Boolean(user && req.session?.userId === user.id),
    };
  }

  /**
   * Public: accepts an invitation. Creates a pending account for the invited email, or links the signed-in account
   * with that email, and grants the invited role in the inviting organization only.
   */
  async accept(
    input: AcceptStaffInvitationInput,
    req: Request,
  ): Promise<{ role: InvitableStaffRole; requiresEmailVerification: boolean; email: string }> {
    const inv = await this.findUsable(input.token);
    const existing = await this.dataSource.getRepository(User).findOne({ where: { email: inv.email } });
    const sessionUserId = req.session?.userId;

    if (sessionUserId && (!existing || existing.id !== sessionUserId)) {
      await this.audit.record({
        action: 'staff_invitation.accepted',
        outcome: 'DENIED',
        actorUserId: sessionUserId,
        organizationId: inv.organizationId,
        resourceType: 'StaffInvitation',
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

    const user = await this.dataSource.transaction(async (em) => {
      const [, accepted] = await em.query(
        `UPDATE staff_invitations SET accepted_at = now()
          WHERE id = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND superseded_at IS NULL AND expires_at > now()`,
        [inv.id],
      );
      if (accepted !== 1) throw invitationInvalid();

      const account =
        existing ??
        (await em.getRepository(User).save(
          em.getRepository(User).create({
            email: inv.email,
            fullName: `${inv.givenName} ${inv.familyName}`,
            passwordHash: passwordHash!,
            status: 'PENDING_VERIFICATION',
            termsVersion: CURRENT_TERMS_VERSION,
            termsAcceptedAt: new Date(),
            passwordChangedAt: new Date(),
          }),
        ));
      await em.getRepository(StaffInvitation).update({ id: inv.id }, { acceptedByUserId: account.id });
      await em
        .createQueryBuilder()
        .insert()
        .into(OrganizationMembership)
        .values({
          userId: account.id,
          organizationId: inv.organizationId,
          role: inv.role,
          grantedByUserId: inv.invitedByUserId,
        })
        .orIgnore()
        .execute();
      await this.audit.record(
        {
          action: 'staff_invitation.accepted',
          outcome: 'SUCCESS',
          actorUserId: account.id,
          organizationId: inv.organizationId,
          resourceType: 'StaffInvitation',
          resourceId: inv.id,
          metadata: { newAccount: !existing, role: inv.role },
        },
        em,
      );
      return account;
    });

    if (!existing) await this.auth.issueVerificationCode(user);
    // The caller proved control of this address by holding the emailed token; returned so the client can verify it.
    return { role: inv.role, requiresEmailVerification: !existing, email: inv.email };
  }

  // ------------------------------------------------------------------ helpers

  private async assertNotAlreadyMember(organizationId: string, email: string, role: InvitableStaffRole) {
    const [{ n }]: Array<{ n: number }> = await this.dataSource.query(
      `SELECT count(*)::int AS n FROM organization_memberships m JOIN users u ON u.id = m.user_id
        WHERE m.organization_id = $1 AND u.email = $2 AND m.role = $3 AND m.status = 'ACTIVE'`,
      [organizationId, email, role],
    );
    if (n) throw conflict('This person already has that role in the organization');
  }

  private async findUsable(token: string): Promise<StaffInvitation> {
    const inv = await this.dataSource
      .getRepository(StaffInvitation)
      .createQueryBuilder('i')
      .where('i.token_hash = :hash', { hash: this.secrets.hash(token, TOKEN_CONTEXT) })
      .andWhere('i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.superseded_at IS NULL AND i.expires_at > now()')
      .getOne();
    if (!inv) {
      await this.audit.recordSafely({ action: 'staff_invitation.token_rejected', outcome: 'FAILURE' });
      throw invitationInvalid();
    }
    return inv;
  }

  private async forStaff(
    actor: Actor,
    id: string,
    action: 'staffInvitation.read' | 'staffInvitation.create',
  ): Promise<StaffInvitation> {
    const inv = await this.dataSource.getRepository(StaffInvitation).findOne({ where: { id } });
    if (!inv || !actor.memberships.some((m) => m.organizationId === inv.organizationId)) throw notFound('Invitation');
    await this.authz.authorize(actor, action, {
      organizationId: inv.organizationId,
      resourceType: 'StaffInvitation',
      resourceId: id,
    });
    return inv;
  }

  /** The token exists only here and in the email; delivery cannot be queued for retry, so staff can resend. */
  private async deliver(invitation: StaffInvitation, token: string): Promise<void> {
    const org = await this.dataSource.getRepository(Organization).findOneByOrFail({ id: invitation.organizationId });
    const url = `${this.config.get('FRONTEND_URL')}/invitations/staff/accept#token=${token}`;
    const outcome = await this.email.sendNow(
      {
        to: invitation.email,
        ...EmailTemplates.staffInvitation(url, org.name, invitation.role, STAFF_INVITATION_TTL_HOURS),
      },
      'staff_invitation',
    );
    await this.dataSource.getRepository(StaffInvitation).update(
      { id: invitation.id },
      {
        deliveryStatus: outcome.status === 'SENT' ? 'SENT' : 'FAILED',
        deliveryErrorClass: outcome.errorClass ?? null,
      },
    );
  }

  private async view(id: string): Promise<StaffInvitationView> {
    return toView(await this.dataSource.getRepository(StaffInvitation).findOneByOrFail({ id }));
  }
}
