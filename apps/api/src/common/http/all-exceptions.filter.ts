import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { PinoLogger } from 'nestjs-pino';
import { ErrorCode, ErrorEnvelope } from './error-codes';

const STATUS_CODES: Partial<Record<number, ErrorCode>> = {
  400: ErrorCode.VALIDATION_FAILED,
  401: ErrorCode.UNAUTHENTICATED,
  403: ErrorCode.FORBIDDEN,
  404: ErrorCode.NOT_FOUND,
  409: ErrorCode.CONFLICT,
  413: ErrorCode.PAYLOAD_TOO_LARGE,
  429: ErrorCode.RATE_LIMITED,
};

const GENERIC_MESSAGES: Partial<Record<number, string>> = {
  401: 'Authentication required',
  403: 'You are not allowed to perform this action',
  404: 'Resource not found',
  413: 'Request body too large',
  429: 'Too many requests, please try again later',
};

interface BodyParserError {
  type?: string;
  status?: number;
}

/**
 * Maps every error to the standard envelope. Unknown errors become a generic 500: their messages and stacks are logged
 * (without request data) but never returned to the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext('AllExceptionsFilter');
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const correlationId = typeof req.id === 'string' ? req.id : undefined;
    const envelope = this.toEnvelope(exception);
    envelope.correlationId = correlationId;

    if (envelope.statusCode >= 500) {
      // Log the error class and stack only; messages from drivers can embed query parameters.
      const err = exception instanceof Error ? exception : undefined;
      this.logger.error(
        { errorClass: err?.constructor?.name ?? typeof exception, stack: err?.stack },
        'Unhandled error',
      );
    }
    if (!res.headersSent) res.status(envelope.statusCode).json(envelope);
  }

  private toEnvelope(exception: unknown): ErrorEnvelope {
    if (exception instanceof ThrottlerException) {
      return { statusCode: 429, code: ErrorCode.RATE_LIMITED, message: GENERIC_MESSAGES[429]! };
    }
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const body = exception.getResponse();
      const structured = typeof body === 'object' && body !== null ? (body as Partial<ErrorEnvelope>) : {};
      const code = (structured.code as string | undefined) ?? STATUS_CODES[statusCode] ?? ErrorCode.INTERNAL_ERROR;
      // Only AppException-style bodies carry curated messages; framework messages are replaced by generic ones.
      const message =
        structured.code && typeof structured.message === 'string'
          ? structured.message
          : (GENERIC_MESSAGES[statusCode] ?? (statusCode < 500 ? 'Request could not be processed' : 'Internal error'));
      return { statusCode, code, message, ...(structured.details ? { details: structured.details } : {}) };
    }
    const parserError = exception as BodyParserError;
    if (parserError?.type === 'entity.too.large') {
      return { statusCode: 413, code: ErrorCode.PAYLOAD_TOO_LARGE, message: GENERIC_MESSAGES[413]! };
    }
    if (parserError?.type === 'entity.parse.failed') {
      return { statusCode: 400, code: ErrorCode.VALIDATION_FAILED, message: 'Malformed JSON body' };
    }
    return { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, code: ErrorCode.INTERNAL_ERROR, message: 'Internal error' };
  }
}
