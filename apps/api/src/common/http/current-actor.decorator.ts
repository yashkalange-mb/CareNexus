import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import type { Actor } from '../../authorization/roles';
import '../../identity/session/session.types';

/** Injects the authenticated actor resolved by SessionAuthGuard. */
export const CurrentActor = createParamDecorator((_data: unknown, ctx: ExecutionContext): Actor => {
  const req = ctx.switchToHttp().getRequest<Request>();
  if (!req.actor) throw new UnauthorizedException();
  return req.actor;
});
