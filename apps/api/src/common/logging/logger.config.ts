import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Params } from 'nestjs-pino';
import type { AppEnv } from '../../config/env.schema';

/**
 * Defence-in-depth redaction. The primary control is that request/response bodies, headers and user objects are never
 * serialised; these paths catch accidental inclusion in structured log calls.
 */
export const REDACT_PATHS = [
  'password',
  '*.password',
  'newPassword',
  '*.newPassword',
  'currentPassword',
  '*.currentPassword',
  'otp',
  '*.otp',
  'code',
  '*.code',
  'token',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  'clientSecret',
  '*.clientSecret',
  'secret',
  '*.secret',
  'cookie',
  '*.cookie',
  'req.headers',
  'res.headers',
  'authorization',
  '*.authorization',
  'email',
  '*.email',
  'phone',
  '*.phone',
  'name',
  '*.fullName',
  '*.birthDate',
  'body',
  '*.body',
];

/** Strips query strings so that tokens accidentally placed in URLs never reach logs. */
const pathOnly = (url: string | undefined) => (url ?? '').split('?')[0];

/**
 * Test seam: when set before the application is created, logs are written to this stream instead of stdout so tests
 * can assert that no secrets or personal data are logged.
 */
export const logSink: { stream?: NodeJS.WritableStream } = {};

export function buildLoggerParams(env: Pick<AppEnv, 'LOG_LEVEL' | 'NODE_ENV'>): Params {
  const options = {
    level: env.LOG_LEVEL,
    redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
    // The correlation id is assigned earlier by correlationIdMiddleware; fall back defensively.
    genReqId: (req: IncomingMessage) => req.id ?? randomUUID(),
    serializers: {
      req: (req: { id: string; method: string; url: string }) => ({
        correlationId: req.id,
        method: req.method,
        path: pathOnly(req.url),
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
    customProps: () => ({ app: 'carenexus-api' }),
    autoLogging: { ignore: (req: IncomingMessage) => (req.url ?? '').startsWith('/api/v1/health') },
    transport:
      env.NODE_ENV === 'development' && !logSink.stream
        ? { target: 'pino-pretty', options: { singleLine: true } }
        : undefined,
  };
  return { pinoHttp: logSink.stream ? [options, logSink.stream] : options };
}
