# Proposal

## Why

Patients must join an organization through a controlled, auditable path: invited by staff, proving control of their
email, supplying only the information the POC needs, passing a staff identity review, accepting required consent
documents and being activated by an authorized coordinator — never by changing their own status.

## What Changes

- Patient invitations by coordinators/administrators with single-use, expiring tokens (stored as hashes), delivery
  tracking, resend and revoke.
- Invitation acceptance that creates (or links) the patient account and the PATIENT membership.
- An explicit onboarding state machine (INVITED → EMAIL_PENDING → EMAIL_VERIFIED → INFORMATION_PENDING →
  IDENTITY_REVIEW_PENDING → CONSENT_PENDING → READY_FOR_ACTIVATION → ACTIVE, plus REJECTED and CANCELLED) enforced
  on the server with a full transition history.
- Save-and-resume onboarding information, submission, staff identity review (approve / reject / request
  corrections) and activation, which triggers creation of the FHIR Patient through the outbox.
- Versioned consent documents and per-version consent decisions as onboarding prerequisites.
- Patient onboarding wizard and coordinator onboarding queue/detail screens.

Out of scope: legal identity proofing services, document upload, consent withdrawal and document authoring (added by
the consent-management change).

## Capabilities

### New Capabilities
- `patient-onboarding`: invitations, acceptance, onboarding state machine, information collection, identity review and activation.
- `consent-management`: consent documents and versions, presentation and version-specific decisions.

### Modified Capabilities

## Impact

New `patients`, `onboarding` and `consent` API modules; migration adding patient_profiles, patient_invitations,
onboarding_cases, onboarding_transitions, identity_reviews, consent_documents, consent_document_versions,
consent_decisions. New web routes: invitation acceptance, patient onboarding wizard, coordinator queue and detail.
