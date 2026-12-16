import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AppException } from '../../common/http/app-exception';
import { ErrorCode } from '../../common/http/error-codes';
import { CsrfService } from './csrf.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Requires a valid CSRF token on every state-changing request, including unauthenticated ones (login, register). */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly csrf: CsrfService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method)) return true;
    if (!this.csrf.isValid(req)) {
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.CSRF_INVALID, 'Missing or invalid CSRF token');
    }
    return true;
  }
}
