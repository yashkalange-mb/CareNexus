import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { PinoLogger } from 'nestjs-pino';
import { DataSource, EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { DomainEvents } from '../common/events/domain-events';
import { AppException } from '../common/http/app-exception';
import { ErrorCode } from '../common/http/error-codes';
import { AppConfigService } from '../config/app-config.service';
import { EmailService } from '../notifications/email.service';
import { EmailTemplates } from '../notifications/templates/email-templates';
import {
  ChangePasswordInput,
  CURRENT_TERMS_VERSION,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  VerifyEmailInput,
} from './auth.schemas';
import { PasswordHasher } from './crypto/password-hasher.service';
import { SecretTokenService } from './crypto/secret-token.service';
import { EmailVerificationChallenge } from './entities/email-verification-challenge.entity';
import { PasswordResetToken } from './entities/password-reset-token.entity';
import { User } from './entities/user.entity';
import { SessionService } from './session/session.service';
import { CurrentUserView, UsersService } from './users.service';

export const OTP_TTL_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_MAX_PER_HOUR = 5;
export const RESET_TTL_MINUTES = 30;
export const RESET_MAX_PER_HOUR = 3;
export const LOCKOUT_THRESHOLD = 5;
export const LOCKOUT_MINUTES = 15;

export const GENERIC_ACCEPTED = {
  message: 'If the details are valid, we have sent an email with next steps.',
} as const;

const invalidCredentials = () =>
  new AppException(HttpStatus.UNAUTHORIZED, ErrorCode.INVALID_CREDENTIALS, 'Invalid email or password');
const verificationFailed = () =>
  new AppException(HttpStatus.BAD_REQUEST, ErrorCode.VERIFICATION_FAILED, 'The code is invalid or has expired');
const resetTokenInvalid = () =>
  new AppException(HttpStatus.BAD_REQUEST, ErrorCode.RESET_TOKEN_INVALID, 'This reset link is invalid or has expired');

@Injectable()
export class AuthService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly users: UsersService,
    private readonly hasher: PasswordHasher,
    private readonly secrets: SecretTokenService,
    private readonly sessions: SessionService,
    private readonly email: EmailService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
    private readonly logger: PinoLogger,
    private readonly events: DomainEvents,
  ) {
    this.logger.setContext('AuthService');
  }

  // ---------------------------------------------------------------- registration & verification

  async register(input: RegisterInput): Promise<typeof GENERIC_ACCEPTED> {
    // Hash first so the duplicate and new-account paths cost the same.
    const passwordHash = await this.hasher.hash(input.password);
    const existing = await this.users.findByEmail(input.email);
    if (existing) {
      await this.audit.record({
        action: 'auth.register',
        outcome: 'FAILURE',
        resourceType: 'User',
        resourceId: existing.id,
        metadata: { reason: 'email_in_use' },
      });
      if (existing.status === 'PENDING_VERIFICATION') await this.issueVerificationCode(existing);
      return GENERIC_ACCEPTED;
    }

    const user = await this.dataSource.transaction(async (em) => {
      const created = await em.getRepository(User).save(
        em.getRepository(User).create({
          email: input.email,
          fullName: input.fullName,
          passwordHash,
          status: 'PENDING_VERIFICATION',
          termsVersion: CURRENT_TERMS_VERSION,
          termsAcceptedAt: new Date(),
          passwordChangedAt: new Date(),
        }),
      );
      await this.audit.record(
        {
          action: 'auth.register',
          outcome: 'SUCCESS',
          actorUserId: created.id,
          resourceType: 'User',
          resourceId: created.id,
        },
        em,
      );
      return created;
    });
    await this.issueVerificationCode(user);
    return GENERIC_ACCEPTED;
  }

  async resendVerification(emailAddress: string): Promise<typeof GENERIC_ACCEPTED> {
    const user = await this.users.findByEmail(emailAddress);
    if (user?.status === 'PENDING_VERIFICATION') await this.issueVerificationCode(user);
    return GENERIC_ACCEPTED;
  }

  /** Issues a new code (superseding older ones) unless the hourly limit for the account is reached. */
  async issueVerificationCode(user: Pick<User, 'id' | 'email'>): Promise<boolean> {
    const code = this.secrets.generateOtp();
    const issued = await this.dataSource.transaction(async (em) => {
      // Serialise issuance per user so the hourly limit cannot be raced.
      await em.query(`SELECT id FROM users WHERE id = $1 FOR UPDATE`, [user.id]);
      const [{ count }] = await em.query(
        `SELECT count(*)::int AS count FROM email_verification_challenges
          WHERE user_id = $1 AND purpose = 'EMAIL_VERIFICATION' AND created_at > now() - interval '1 hour'`,
        [user.id],
      );
      if (count >= OTP_MAX_PER_HOUR) return false;
      await em.query(
        `UPDATE email_verification_challenges SET superseded_at = now()
          WHERE user_id = $1 AND purpose = 'EMAIL_VERIFICATION' AND consumed_at IS NULL AND superseded_at IS NULL`,
        [user.id],
      );
      const id = randomUUID();
      await em.getRepository(EmailVerificationChallenge).insert({
        id,
        userId: user.id,
        purpose: 'EMAIL_VERIFICATION',
        codeHash: this.secrets.hash(code, id),
        expiresAt: new Date(Date.now() + OTP_TTL_MINUTES * 60_000),
        maxAttempts: OTP_MAX_ATTEMPTS,
      });
      return true;
    });
    if (!issued) {
      await this.audit.record({
        action: 'auth.verification_code_issued',
        outcome: 'DENIED',
        resourceType: 'User',
        resourceId: user.id,
        policyDecision: 'rate_limited',
      });
      return false;
    }
    const outcome = await this.email.sendNow(
      { to: user.email, ...EmailTemplates.verificationCode(code, OTP_TTL_MINUTES) },
      'verification_code',
    );
    await this.audit.record({
      action: 'auth.verification_code_issued',
      outcome: outcome.status === 'SENT' ? 'SUCCESS' : 'FAILURE',
      resourceType: 'User',
      resourceId: user.id,
      metadata: outcome.errorClass ? { deliveryError: outcome.errorClass } : undefined,
    });
    return true;
  }

  async verifyEmail(input: VerifyEmailInput): Promise<{ verified: true }> {
    const user = await this.users.findByEmail(input.email);
    if (!user || user.status !== 'PENDING_VERIFICATION') throw verificationFailed();

    // Count the attempt atomically before comparing, so parallel guesses cannot exceed the limit.
    const [attempted]: [Array<{ id: string; code_hash: string }>, number] = await this.dataSource.query(
      `UPDATE email_verification_challenges SET attempts = attempts + 1
        WHERE id = (SELECT id FROM email_verification_challenges
                     WHERE user_id = $1 AND purpose = 'EMAIL_VERIFICATION'
                       AND consumed_at IS NULL AND superseded_at IS NULL
                     ORDER BY created_at DESC LIMIT 1)
          AND attempts < max_attempts AND expires_at > now()
          AND consumed_at IS NULL AND superseded_at IS NULL
        RETURNING id, code_hash`,
      [user.id],
    );

    const challenge = attempted[0];
    if (!challenge || !this.secrets.matches(input.code, challenge.id, challenge.code_hash)) {
      await this.audit.record({
        action: 'auth.email_verified',
        outcome: 'FAILURE',
        resourceType: 'User',
        resourceId: user.id,
        metadata: { reason: challenge ? 'mismatch' : 'no_usable_challenge' },
      });
      throw verificationFailed();
    }

    await this.dataSource.transaction(async (em) => {
      const consumed = await em.query(
        `UPDATE email_verification_challenges SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL`,
        [challenge.id],
      );
      if (consumed[1] !== 1) throw verificationFailed();
      await em
        .getRepository(User)
        .update({ id: user.id, status: 'PENDING_VERIFICATION' }, { status: 'ACTIVE', emailVerifiedAt: new Date() });
      await this.audit.record(
        {
          action: 'auth.email_verified',
          outcome: 'SUCCESS',
          actorUserId: user.id,
          resourceType: 'User',
          resourceId: user.id,
        },
        em,
      );
      // Lets workflows (e.g. patient onboarding) react inside the same transaction.
      await this.events.emit('emailVerified', em, { userId: user.id });
    });
    return { verified: true };
  }

  // ---------------------------------------------------------------- login / logout

  async login(input: LoginInput, req: Request): Promise<CurrentUserView> {
    const user = await this.users.findByEmailWithSecret(input.email);
    if (!user) {
      await this.hasher.verifyAgainstDummy(input.password);
      await this.recordLogin('FAILURE', null, 'unknown_account');
      throw invalidCredentials();
    }

    const locked = user.lockedUntil !== null && user.lockedUntil > new Date();
    const passwordOk = await this.hasher.verify(user.passwordHash, input.password);

    if (locked) {
      await this.recordLogin('FAILURE', user.id, 'locked');
      throw invalidCredentials();
    }
    if (!passwordOk) {
      await this.registerFailedLogin(user.id);
      throw invalidCredentials();
    }
    if (user.status === 'PENDING_VERIFICATION') {
      await this.issueVerificationCode(user);
      await this.recordLogin('FAILURE', user.id, 'email_not_verified');
      throw invalidCredentials();
    }
    if (user.status !== 'ACTIVE') {
      await this.recordLogin('FAILURE', user.id, 'account_disabled');
      throw invalidCredentials();
    }

    await this.dataSource
      .getRepository(User)
      .update({ id: user.id }, { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() });
    await this.sessions.establish(req, user.id, user.sessionVersion);
    await this.recordLogin('SUCCESS', user.id);
    return (await this.users.currentUserView(user.id))!;
  }

  async logout(req: Request, res: Response): Promise<void> {
    const userId = req.session?.userId;
    await this.sessions.destroy(req, res);
    if (userId) {
      await this.audit.record({
        action: 'auth.logout',
        outcome: 'SUCCESS',
        actorUserId: userId,
        resourceType: 'User',
        resourceId: userId,
      });
    }
  }

  private async registerFailedLogin(userId: string): Promise<void> {
    const [rows] = await this.dataSource.query(
      `UPDATE users SET
          failed_login_count = CASE WHEN failed_login_count + 1 >= $2 THEN 0 ELSE failed_login_count + 1 END,
          locked_until = CASE WHEN failed_login_count + 1 >= $2 THEN now() + ($3 || ' minutes')::interval ELSE locked_until END
        WHERE id = $1
        RETURNING locked_until > now() AS locked`,
      [userId, LOCKOUT_THRESHOLD, String(LOCKOUT_MINUTES)],
    );
    const nowLocked = rows?.[0]?.locked === true;
    await this.recordLogin('FAILURE', userId, nowLocked ? 'bad_password_locked' : 'bad_password');
  }

  private recordLogin(outcome: 'SUCCESS' | 'FAILURE', userId: string | null, reason?: string): Promise<void> {
    return this.audit.record({
      action: 'auth.login',
      outcome,
      actorUserId: outcome === 'SUCCESS' ? userId : null,
      resourceType: userId ? 'User' : undefined,
      resourceId: userId ?? undefined,
      metadata: reason ? { reason } : undefined,
    });
  }

  // ---------------------------------------------------------------- password recovery & change

  async forgotPassword(emailAddress: string): Promise<typeof GENERIC_ACCEPTED> {
    const user = await this.users.findByEmail(emailAddress);
    if (!user || user.status !== 'ACTIVE') return GENERIC_ACCEPTED;

    const token = this.secrets.generateToken();
    const issued = await this.dataSource.transaction(async (em) => {
      await em.query(`SELECT id FROM users WHERE id = $1 FOR UPDATE`, [user.id]);
      const [{ count }] = await em.query(
        `SELECT count(*)::int AS count FROM password_reset_tokens WHERE user_id = $1 AND created_at > now() - interval '1 hour'`,
        [user.id],
      );
      if (count >= RESET_MAX_PER_HOUR) return false;
      // Only the newest link works.
      await em.query(`UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL`, [
        user.id,
      ]);
      await em.getRepository(PasswordResetToken).insert({
        userId: user.id,
        tokenHash: this.secrets.hash(token, 'password-reset'),
        expiresAt: new Date(Date.now() + RESET_TTL_MINUTES * 60_000),
      });
      return true;
    });
    if (!issued) {
      await this.audit.record({
        action: 'auth.password_reset_requested',
        outcome: 'DENIED',
        resourceType: 'User',
        resourceId: user.id,
        policyDecision: 'rate_limited',
      });
      return GENERIC_ACCEPTED;
    }
    // Token travels in the URL fragment, which browsers never send to servers or proxies.
    const url = `${this.config.get('FRONTEND_URL')}/reset-password#token=${token}`;
    const outcome = await this.email.sendNow(
      { to: user.email, ...EmailTemplates.passwordReset(url, RESET_TTL_MINUTES) },
      'password_reset',
    );
    await this.audit.record({
      action: 'auth.password_reset_requested',
      outcome: outcome.status === 'SENT' ? 'SUCCESS' : 'FAILURE',
      resourceType: 'User',
      resourceId: user.id,
    });
    return GENERIC_ACCEPTED;
  }

  async resetPassword(input: ResetPasswordInput): Promise<{ reset: true }> {
    const passwordHash = await this.hasher.hash(input.newPassword);
    const user = await this.dataSource.transaction(async (em) => {
      const [rows] = await em.query(
        `UPDATE password_reset_tokens SET used_at = now()
          WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
          RETURNING user_id`,
        [this.secrets.hash(input.token, 'password-reset')],
      );
      const userId: string | undefined = rows?.[0]?.user_id;
      if (!userId) return null;
      const target = await em.getRepository(User).findOne({ where: { id: userId } });
      if (!target || target.status !== 'ACTIVE') return null;
      await this.applyNewPassword(em, target.id, passwordHash);
      await this.audit.record(
        {
          action: 'auth.password_reset',
          outcome: 'SUCCESS',
          actorUserId: target.id,
          resourceType: 'User',
          resourceId: target.id,
        },
        em,
      );
      return target;
    });
    if (!user) {
      await this.audit.record({
        action: 'auth.password_reset',
        outcome: 'FAILURE',
        metadata: { reason: 'invalid_token' },
      });
      throw resetTokenInvalid();
    }
    await this.sessions.purgeAllForUser(user.id);
    await this.email.sendNow({ to: user.email, ...EmailTemplates.passwordChanged() }, 'password_changed');
    return { reset: true };
  }

  async changePassword(userId: string, input: ChangePasswordInput, req: Request): Promise<{ changed: true }> {
    const user = await this.users.findByIdWithSecret(userId);
    if (!user || !(await this.hasher.verify(user.passwordHash, input.currentPassword))) {
      await this.audit.record({
        action: 'auth.password_changed',
        outcome: 'FAILURE',
        actorUserId: userId,
        resourceType: 'User',
        resourceId: userId,
        metadata: { reason: 'bad_current_password' },
      });
      throw invalidCredentials();
    }
    const passwordHash = await this.hasher.hash(input.newPassword);
    const newVersion = await this.dataSource.transaction(async (em) => {
      const version = await this.applyNewPassword(em, userId, passwordHash);
      await this.audit.record(
        {
          action: 'auth.password_changed',
          outcome: 'SUCCESS',
          actorUserId: userId,
          resourceType: 'User',
          resourceId: userId,
        },
        em,
      );
      return version;
    });
    await this.sessions.purgeAllForUser(userId);
    await this.sessions.rotate(req, newVersion);
    await this.email.sendNow({ to: user.email, ...EmailTemplates.passwordChanged() }, 'password_changed');
    return { changed: true };
  }

  /** Sets the password and bumps the session version, which revokes every existing session. */
  private async applyNewPassword(em: EntityManager, userId: string, passwordHash: string): Promise<number> {
    const [rows] = await em.query(
      `UPDATE users SET password_hash = $2, password_changed_at = now(), session_version = session_version + 1,
              failed_login_count = 0, locked_until = NULL, updated_at = now()
        WHERE id = $1 RETURNING session_version`,
      [userId, passwordHash],
    );
    return rows[0].session_version as number;
  }
}
