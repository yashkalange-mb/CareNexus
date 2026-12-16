# Proposal

## Why

Consent must be manageable over time: organizations publish new document versions, patients withdraw consent, staff
need to see consent history, and specific operations must check consent through one central policy rather than a
single "consented" flag. Interoperable systems also need the decisions as FHIR `Consent` resources.

## What Changes

- Administrator management of consent documents: create documents, draft new versions, edit drafts, publish (which
  retires the previous version and triggers re-consent when the change is material).
- Patient withdrawal of an accepted document (new append-only record; history preserved; no account or record deletion).
- Staff view of a patient's consent status and history (coordinators; assigned clinicians).
- A central consent-policy service with an explicit operation → required-document map; clinician care-plan writes
  require current TREATMENT consent; operations not listed are never blocked by consent.
- FHIR `Consent` per patient and document, kept in sync through the outbox.

Out of scope: proxy/guardian consent, e-signature capture, jurisdiction-specific legal bases (flagged for legal review).

## Capabilities

### New Capabilities

### Modified Capabilities
- `consent-management`: adds document authoring/publication, withdrawal, staff history, central policy evaluation and FHIR Consent.
- `care-plans-goals`: clinician writes now require current TREATMENT consent when the organization publishes one.

## Impact

New admin consent endpoints, `POST /consent/:documentId/withdraw`, `GET /patients/:id/consents`; ConsentPolicyService
used by the care-plans module; `fhir.consent.sync` outbox handler; admin and patient web pages.
