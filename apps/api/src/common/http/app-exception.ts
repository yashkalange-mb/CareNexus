import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode, ErrorEnvelope } from './error-codes';

/** Domain-level HTTP error carrying a stable error code. */
export class AppException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorEnvelope['details'],
  ) {
    super({ code, message, details }, status);
  }
}

export const notFound = (what = 'Resource') =>
  new AppException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, `${what} not found`);
export const forbidden = (message = 'You are not allowed to perform this action') =>
  new AppException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, message);
export const conflict = (message: string) => new AppException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, message);
export const invalidTransition = (from: string, to: string) =>
  new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.INVALID_STATE_TRANSITION,
    `Transition from ${from} to ${to} is not allowed`,
  );
export const badRequest = (message: string) =>
  new AppException(HttpStatus.BAD_REQUEST, ErrorCode.VALIDATION_FAILED, message);
