import { describe, expect, it } from 'vitest';
import { describeError } from '@/lib/errors';
import { actionLabel, errorClassLabel, outboxTypeLabel } from '@/lib/labels';
import { humanize, STATUS_VOCABULARIES, statusLabel, statusMeta, type StatusDomain } from '@/lib/status';
import { ApiError } from '@/services/api-error';

describe('status mappings', () => {
  it('maps known codes to plain-language labels and tones', () => {
    expect(statusMeta('onboarding', 'IDENTITY_REVIEW_PENDING')).toMatchObject({ label: 'Awaiting review' });
    expect(statusMeta('consent', 'WITHDRAWN').tone).toBe('warning');
    expect(statusLabel('identityReview', 'CORRECTIONS_REQUESTED')).toMatch(/correction/i);
  });

  it('humanizes unknown codes instead of showing raw enum values', () => {
    expect(statusLabel('task', 'ON_HOLD_FOR_REVIEW')).toBe('On hold for review');
    expect(humanize('SOME_NEW_STATE')).toBe('Some new state');
  });

  it('never renders empty, null or undefined as a label', () => {
    for (const v of [null, undefined, '']) {
      const label = statusLabel('carePlan', v);
      expect(label).not.toMatch(/undefined|null/);
      expect(label.length).toBeGreaterThan(0);
    }
  });

  it('gives every vocabulary entry a non-empty label that is not the raw code', () => {
    for (const [domain, vocab] of Object.entries(STATUS_VOCABULARIES)) {
      for (const code of Object.keys(vocab)) {
        const label = statusLabel(domain as StatusDomain, code);
        expect(label, `${domain}.${code}`).toBeTruthy();
        if (/_/.test(code)) expect(label, `${domain}.${code}`).not.toBe(code);
      }
    }
  });
});

describe('operational labels', () => {
  it('labels audit actions, outbox operations and error classes without exposing raw codes', () => {
    expect(actionLabel('consent.policy_denied')).toBe('Blocked by consent policy');
    expect(outboxTypeLabel('fhir.consent.sync')).toBe('Sync FHIR Consent');
    expect(outboxTypeLabel('notification.email')).toBe('Send notification email');
    expect(errorClassLabel('timeout')).toMatch(/did not respond/);
  });
});

describe('describeError', () => {
  const err = (status: number, code = 'X', message = 'Generic server message') => new ApiError(status, code, message, 'corr-1');

  it.each([
    [400, 'validation', 'none'],
    [401, 'unauthenticated', 'sign-in'],
    [403, 'forbidden', 'none'],
    [404, 'not-found', 'none'],
    [409, 'conflict', 'reload'],
    [422, 'validation', 'none'],
    [429, 'rate-limited', 'none'],
    [500, 'unexpected', 'retry'],
    [503, 'service-unavailable', 'retry'],
  ] as const)('maps HTTP %i to %s with %s recovery', (status, kind, recovery) => {
    const d = describeError(err(status));
    expect(d.kind).toBe(kind);
    expect(d.recovery).toBe(recovery);
    expect(d.correlationId).toBe('corr-1');
  });

  it('prefers stable error codes over the HTTP status', () => {
    expect(describeError(err(409, 'CONSENT_REQUIRED')).kind).toBe('consent-required');
    expect(describeError(err(409, 'INVALID_STATE_TRANSITION')).kind).toBe('invalid-state');
    expect(describeError(err(503, 'INTEGRATION_UNAVAILABLE')).kind).toBe('service-unavailable');
    expect(describeError(err(0, 'NETWORK_ERROR')).kind).toBe('network');
  });

  it('does not leak internals for 404/403 or non-API errors', () => {
    const notFound = describeError(err(404, 'NOT_FOUND', 'Patient 123 not found in table patient_profile'));
    expect(notFound.description).not.toMatch(/patient_profile|123/);
    const forbidden = describeError(err(403));
    expect(forbidden.description).not.toMatch(/Generic server message/);
    const raw = describeError(new Error('ECONNREFUSED at /srv/app/node_modules/pg/lib/client.js'));
    expect(raw.kind).toBe('unexpected');
    expect(raw.description).not.toMatch(/ECONNREFUSED|node_modules/);
  });
});
