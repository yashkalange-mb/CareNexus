import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { RequestContext } from '../context/request-context';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * First middleware in the chain: accepts a well-formed client `X-Correlation-Id` or generates one, echoes it, and
 * opens the async request context used by logging and audit.
 */
export function correlationIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const supplied = req.headers['x-correlation-id'];
  const id = typeof supplied === 'string' && UUID.test(supplied) ? supplied : randomUUID();
  (req as Request & { id: string }).id = id;
  res.setHeader('X-Correlation-Id', id);
  RequestContext.run({ correlationId: id }, next);
}
