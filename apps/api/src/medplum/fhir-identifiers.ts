import type { Identifier, Reference, Resource } from '@medplum/fhirtypes';

/**
 * Identifier systems for resources CareNexus creates. They make creation idempotent (search/conditional create by
 * identifier) and let other systems correlate records. `carenexus.example` is a placeholder namespace: replace it with
 * a domain the operating organization controls before production use.
 */
export const IDENTIFIER_SYSTEM = {
  patient: 'https://fhir.carenexus.example/sid/patient',
  carePlan: 'https://fhir.carenexus.example/sid/care-plan',
  goal: 'https://fhir.carenexus.example/sid/goal',
  task: 'https://fhir.carenexus.example/sid/task',
  careTeam: 'https://fhir.carenexus.example/sid/care-team',
  consent: 'https://fhir.carenexus.example/sid/consent',
  organization: 'https://fhir.carenexus.example/sid/organization',
  practitioner: 'https://fhir.carenexus.example/sid/practitioner',
} as const;

export const identifier = (system: string, value: string): Identifier => ({ system, value, use: 'official' });

export const identifierQuery = (system: string, value: string) =>
  `identifier=${encodeURIComponent(`${system}|${value}`)}`;

export const ref = <T extends Resource>(
  resource: { resourceType: T['resourceType']; id?: string },
  display?: string,
): Reference<T> => ({
  reference: `${resource.resourceType}/${resource.id}`,
  ...(display ? { display } : {}),
});

/** Header value for optimistic concurrency on update. */
export const ifMatch = (versionId: string) => ({ headers: { 'If-Match': `W/"${versionId}"` } });
