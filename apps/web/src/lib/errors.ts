import { toast } from 'sonner';
import { isApiError } from '@/services/api-error';

export type ErrorKind =
  | 'validation'
  | 'unauthenticated'
  | 'forbidden'
  | 'not-found'
  | 'conflict'
  | 'consent-required'
  | 'invalid-state'
  | 'rate-limited'
  | 'service-unavailable'
  | 'network'
  | 'unexpected';

export interface ErrorDescription {
  kind: ErrorKind;
  title: string;
  /** User-safe message. Server messages are generic by design; internals are never shown. */
  description: string;
  /** What the user can do next. */
  recovery: 'retry' | 'reload' | 'sign-in' | 'none';
  correlationId?: string;
}

/**
 * Maps any thrown value to a consistent, user-safe description. Branches on the API's stable error codes first and
 * HTTP status second. Never exposes stack traces, SQL, FHIR OperationOutcomes or internal paths: the API already
 * returns generic messages, and anything that is not an ApiError is replaced by a generic message.
 */
export function describeError(e: unknown): ErrorDescription {
  if (!isApiError(e)) {
    return {
      kind: 'unexpected',
      title: 'Something went wrong',
      description: 'An unexpected problem occurred. Please try again.',
      recovery: 'retry',
    };
  }
  const base = { correlationId: e.correlationId };
  switch (e.code) {
    case 'CONSENT_REQUIRED':
      return {
        ...base,
        kind: 'consent-required',
        title: 'Patient consent required',
        description:
          "This change needs the patient's current Treatment consent, which is not in place. Existing records can still be viewed.",
        recovery: 'none',
      };
    case 'INVALID_STATE_TRANSITION':
      return {
        ...base,
        kind: 'invalid-state',
        title: 'This action is no longer available',
        description: 'The record moved to a different stage. Refresh to see its current state.',
        recovery: 'reload',
      };
    case 'INTEGRATION_DISABLED':
      return {
        ...base,
        kind: 'service-unavailable',
        title: 'Clinical records are not available here',
        description: 'The clinical data service is not configured in this environment. Nothing is simulated.',
        recovery: 'none',
      };
    case 'INTEGRATION_UNAVAILABLE':
    case 'INTEGRATION_ERROR':
      return {
        ...base,
        kind: 'service-unavailable',
        title: 'Clinical data service unavailable',
        description: `${e.message} Your other work in CareNexus is not affected.`,
        recovery: 'retry',
      };
    case 'RATE_LIMITED':
      return {
        ...base,
        kind: 'rate-limited',
        title: 'Too many attempts',
        description: 'Please wait a minute before trying again.',
        recovery: 'none',
      };
    case 'NETWORK_ERROR':
      return {
        ...base,
        kind: 'network',
        title: 'Connection problem',
        description: e.message,
        recovery: 'retry',
      };
  }
  switch (e.status) {
    case 400:
    case 422:
      return { ...base, kind: 'validation', title: 'Check the details', description: e.message, recovery: 'none' };
    case 401:
      return {
        ...base,
        kind: 'unauthenticated',
        title: 'Please sign in again',
        description: 'Your session has ended.',
        recovery: 'sign-in',
      };
    case 403:
      return {
        ...base,
        kind: 'forbidden',
        title: "You don't have access to this",
        description: 'Your role or care-team assignment does not allow this.',
        recovery: 'none',
      };
    case 404:
      return {
        ...base,
        kind: 'not-found',
        title: 'Not available',
        description: 'It may have been removed, or you may not have access.',
        recovery: 'none',
      };
    case 409:
      return {
        ...base,
        kind: 'conflict',
        title: "This couldn't be saved",
        // The API's FHIR version-conflict message already tells the user to reload; other conflicts explain themselves.
        description: e.message,
        recovery: 'reload',
      };
    case 429:
      return {
        ...base,
        kind: 'rate-limited',
        title: 'Too many attempts',
        description: 'Please wait a minute before trying again.',
        recovery: 'none',
      };
    case 502:
    case 503:
    case 504:
      return {
        ...base,
        kind: 'service-unavailable',
        title: 'Service temporarily unavailable',
        description: 'Please try again in a moment.',
        recovery: 'retry',
      };
  }
  return {
    ...base,
    kind: 'unexpected',
    title: 'Something went wrong',
    description: e.message || 'An unexpected problem occurred. Please try again.',
    recovery: 'retry',
  };
}

/**
 * Shows one toast per error kind at a time (a stable id replaces rather than stacks identical toasts), so a burst of
 * failing requests never produces a wall of duplicate notifications. Session expiry is handled by the auth provider.
 */
export function notifyError(e: unknown): ErrorDescription {
  const d = describeError(e);
  if (d.kind !== 'unauthenticated') {
    const message = d.kind === 'validation' || d.kind === 'unexpected' ? d.description : d.title;
    const description = d.kind === 'validation' || d.kind === 'unexpected' ? undefined : d.description;
    toast.error(message, { id: `error:${d.kind}`, description });
  }
  return d;
}
