import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Request, Response } from 'express';
import { DataSource } from 'typeorm';
import { AppConfigService } from '../../config/app-config.service';
import { SESSION_COOKIE_PATH } from './session.middleware';
import './session.types';

const promisify = (fn: (cb: (err?: unknown) => void) => void) =>
  new Promise<void>((resolve, reject) => fn((err) => (err ? reject(err) : resolve())));

/**
 * Establishes and tears down sessions. `establish` is the single place a login becomes a session, which is where a
 * future MFA step would hold the session in a "second factor pending" state instead.
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly config: AppConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async establish(req: Request, userId: string, sessionVersion: number): Promise<void> {
    // New session id on every login prevents session fixation.
    await promisify((cb) => req.session.regenerate(cb));
    req.session.userId = userId;
    req.session.sessionVersion = sessionVersion;
    req.session.authenticatedAt = Date.now();
    await promisify((cb) => req.session.save(cb));
  }

  /** Re-binds the current session to a new session version (after a password change) with a fresh id. */
  async rotate(req: Request, sessionVersion: number): Promise<void> {
    const { userId, authenticatedAt } = req.session;
    await promisify((cb) => req.session.regenerate(cb));
    Object.assign(req.session, { userId, authenticatedAt, sessionVersion });
    await promisify((cb) => req.session.save(cb));
  }

  async destroy(req: Request, res: Response): Promise<void> {
    if (req.session) await promisify((cb) => req.session.destroy(cb));
    res.clearCookie(this.config.get('SESSION_COOKIE_NAME'), {
      path: SESSION_COOKIE_PATH,
      domain: this.config.get('COOKIE_DOMAIN'),
      httpOnly: true,
      secure: this.config.get('COOKIE_SECURE'),
      sameSite: 'lax',
    });
  }

  /**
   * Physically deletes every stored session of a user. Revocation is already effective through `session_version`;
   * this is housekeeping so revoked sessions do not linger in the store.
   */
  async purgeAllForUser(userId: string): Promise<void> {
    await this.dataSource.query(`DELETE FROM user_sessions WHERE sess->>'userId' = $1`, [userId]);
  }
}
