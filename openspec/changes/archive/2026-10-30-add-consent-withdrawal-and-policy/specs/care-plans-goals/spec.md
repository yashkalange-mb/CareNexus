# Spec Delta

## ADDED Requirements

### Requirement: Treatment consent required for clinical writes
Creating or changing care plans, goals and tasks by clinicians SHALL require the patient's current acceptance of the
organization's published TREATMENT consent document. Without it the API SHALL respond 409 `CONSENT_REQUIRED` and
record a denied audit event; reading existing plans remains possible for continuity of care.

#### Scenario: Consent withdrawn
- **WHEN** a clinician adds a task to a plan of a patient who withdrew TREATMENT consent
- **THEN** the API responds 409 `CONSENT_REQUIRED` and no FHIR resource is changed

#### Scenario: Patient task completion
- **WHEN** a patient completes their own task after withdrawing TREATMENT consent
- **THEN** the request is not blocked by the consent policy
