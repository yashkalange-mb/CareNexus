import { HttpStatus } from '@nestjs/common';
import { getStatus, isOperationOutcome, OperationOutcomeError } from '@medplum/core';
import { AppException } from '../common/http/app-exception';
import { ErrorCode } from '../common/http/error-codes';

export type FhirErrorClass =
  | 'disabled'
  | 'timeout'
  | 'unavailable'
  | 'rate_limited'
  | 'server_error'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'gone'
  | 'conflict'
  | 'invalid'
  | 'unknown';

const RETRYABLE: ReadonlySet<FhirErrorClass> = new Set(['timeout', 'unavailable', 'rate_limited', 'server_error']);

const TO_API: Record<FhirErrorClass, { status: HttpStatus; code: ErrorCode; message: string }> = {
  disabled: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: ErrorCode.INTEGRATION_DISABLED,
    message: 'Clinical records are unavailable: the FHIR integration is disabled in this environment',
  },
  timeout: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: ErrorCode.INTEGRATION_UNAVAILABLE,
    message: 'The clinical data service did not respond in time. Please try again.',
  },
  unavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: ErrorCode.INTEGRATION_UNAVAILABLE,
    message: 'The clinical data service is unavailable. Please try again later.',
  },
  rate_limited: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: ErrorCode.INTEGRATION_UNAVAILABLE,
    message: 'The clinical data service is busy. Please try again shortly.',
  },
  server_error: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: ErrorCode.INTEGRATION_UNAVAILABLE,
    message: 'The clinical data service reported an error. Please try again later.',
  },
  unauthorized: {
    status: HttpStatus.BAD_GATEWAY,
    code: ErrorCode.INTEGRATION_ERROR,
    message: 'The clinical data service rejected the integration credentials',
  },
  forbidden: {
    status: HttpStatus.BAD_GATEWAY,
    code: ErrorCode.INTEGRATION_ERROR,
    message: 'The integration is not permitted to perform this operation',
  },
  not_found: { status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, message: 'Clinical record not found' },
  gone: { status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND, message: 'Clinical record not found' },
  conflict: {
    status: HttpStatus.CONFLICT,
    code: ErrorCode.CONFLICT,
    message: 'The record was changed by someone else. Reload and try again.',
  },
  invalid: {
    status: HttpStatus.BAD_GATEWAY,
    code: ErrorCode.INTEGRATION_ERROR,
    message: 'The clinical data service rejected the record',
  },
  unknown: {
    status: HttpStatus.BAD_GATEWAY,
    code: ErrorCode.INTEGRATION_ERROR,
    message: 'The clinical data service request failed',
  },
};

/**
 * A translated Medplum/FHIR failure. Carries only a classification and HTTP status: OperationOutcome diagnostics and
 * resource payloads are intentionally dropped because they can contain PHI.
 */
export class FhirIntegrationError extends AppException {
  readonly retryable: boolean;

  constructor(
    readonly errorClass: FhirErrorClass,
    readonly remoteStatus?: number,
  ) {
    const api = TO_API[errorClass];
    super(api.status, api.code, api.message);
    this.retryable = RETRYABLE.has(errorClass);
  }
}

export class IntegrationDisabledError extends FhirIntegrationError {
  constructor() {
    super('disabled');
  }
}

function classifyStatus(status: number): FhirErrorClass {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 410) return 'gone';
  if (status === 409 || status === 412) return 'conflict';
  if (status === 429) return 'rate_limited';
  if (status === 400 || status === 422) return 'invalid';
  if (status === 502 || status === 503 || status === 504) return 'unavailable';
  if (status >= 500) return 'server_error';
  return 'unknown';
}

export function translateMedplumError(err: unknown): FhirIntegrationError {
  if (err instanceof FhirIntegrationError) return err;
  if (err instanceof OperationOutcomeError) {
    const status = getStatus(err.outcome);
    return new FhirIntegrationError(classifyStatus(status), status);
  }
  if (isOperationOutcome(err)) {
    const status = getStatus(err);
    return new FhirIntegrationError(classifyStatus(status), status);
  }
  const e = err as { name?: string; code?: string; cause?: { code?: string } };
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return new FhirIntegrationError('timeout');
  const networkCodes = [
    'ECONNREFUSED',
    'ECONNRESET',
    'ENOTFOUND',
    'EAI_AGAIN',
    'UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_SOCKET',
  ];
  if (e?.name === 'TypeError' || networkCodes.includes(e?.code ?? '') || networkCodes.includes(e?.cause?.code ?? '')) {
    return new FhirIntegrationError('unavailable');
  }
  return new FhirIntegrationError('unknown');
}
