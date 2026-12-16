import { Injectable } from '@nestjs/common';
import { doubleCsrf, type DoubleCsrfUtilities } from 'csrf-csrf';
import type { Request, Response } from 'express';
import { AppConfigService } from '../../config/app-config.service';
import './session.types';

/** Signed double-submit CSRF tokens bound to the server-side session id (csrf-csrf). */
@Injectable()
export class CsrfService {
  private readonly csrf: DoubleCsrfUtilities;

  constructor(config: AppConfigService) {
    const secure = config.get('COOKIE_SECURE');
    this.csrf = doubleCsrf({
      getSecret: () => config.get('CSRF_SECRET'),
      getSessionIdentifier: (req) => req.session?.id ?? '',
      cookieName: secure ? '__Host-carenexus.csrf' : 'carenexus.csrf',
      cookieOptions: { sameSite: 'lax', secure, httpOnly: true, path: '/' },
      getCsrfTokenFromRequest: (req) => req.headers['x-csrf-token'],
    });
  }

  /** Issues a token; ensures anonymous visitors get a persisted session so the binding is stable. */
  issue(req: Request, res: Response): string {
    req.session.csrfIssued = true;
    return this.csrf.generateCsrfToken(req, res, { overwrite: true });
  }

  isValid(req: Request): boolean {
    return this.csrf.validateRequest(req);
  }
}
