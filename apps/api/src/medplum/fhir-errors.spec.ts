import {
  badRequest,
  notFound,
  OperationOutcomeError,
  preconditionFailed,
  serverError,
  tooManyRequests,
  unauthorized,
} from '@medplum/core';
import { FhirIntegrationError, IntegrationDisabledError, translateMedplumError } from './fhir-errors';

describe('translateMedplumError', () => {
  const cases: Array<[string, unknown, string, number, boolean]> = [
    ['not found', new OperationOutcomeError(notFound), 'not_found', 404, false],
    ['version conflict (412)', new OperationOutcomeError(preconditionFailed), 'conflict', 409, false],
    ['rate limited', new OperationOutcomeError(tooManyRequests), 'rate_limited', 503, true],
    ['server error', new OperationOutcomeError(serverError(new Error('boom'))), 'server_error', 503, true],
    ['invalid resource', new OperationOutcomeError(badRequest('Missing required property')), 'invalid', 502, false],
    ['bad credentials', new OperationOutcomeError(unauthorized), 'unauthorized', 502, false],
    ['timeout', Object.assign(new Error('timed out'), { name: 'TimeoutError' }), 'timeout', 503, true],
    ['network failure', new TypeError('fetch failed'), 'unavailable', 503, true],
    ['anything else', new Error('weird'), 'unknown', 502, false],
  ];

  it.each(cases)('%s', (_name, input, errorClass, apiStatus, retryable) => {
    const err = translateMedplumError(input);
    expect(err).toBeInstanceOf(FhirIntegrationError);
    expect(err.errorClass).toBe(errorClass);
    expect(err.getStatus()).toBe(apiStatus);
    expect(err.retryable).toBe(retryable);
  });

  it('never carries OperationOutcome diagnostics into the API response', () => {
    const err = translateMedplumError(
      new OperationOutcomeError(badRequest('Patient.name[0].family John Synthetic invalid')),
    );
    expect(JSON.stringify(err.getResponse())).not.toContain('John');
  });

  it('reports disabled mode as 503 INTEGRATION_DISABLED', () => {
    const err = new IntegrationDisabledError();
    expect(err.getStatus()).toBe(503);
    expect((err.getResponse() as { code: string }).code).toBe('INTEGRATION_DISABLED');
    expect(err.retryable).toBe(false);
  });
});
