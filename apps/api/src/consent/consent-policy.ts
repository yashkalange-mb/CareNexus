import type { ConsentDocumentType } from './entities/consent-document.entity';

/**
 * Operations that are gated by patient consent, and the document type each one requires. Operations not listed here
 * are NEVER blocked by consent state (consent is not a substitute for authorization).
 *
 * Organizational assumptions for the POC (to be confirmed by legal/compliance review):
 *  - Care coordination writes by clinicians are treatment and need TREATMENT consent.
 *  - Optional reminder messages need COMMUNICATIONS consent.
 *  - Reading existing clinical records is not consent-gated (continuity of care, record retention).
 *  - If an organization has not published a document of the required type, the check is NOT_APPLICABLE (allowed).
 */
export const CONSENT_POLICY = {
  'clinical.write': 'TREATMENT',
  'communications.optional': 'COMMUNICATIONS',
} as const satisfies Record<string, ConsentDocumentType>;

export type ConsentGatedOperation = keyof typeof CONSENT_POLICY;
