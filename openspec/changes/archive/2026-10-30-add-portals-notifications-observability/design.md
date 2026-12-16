# Design

## Decisions

- **Tables**: `notifications(id, user_id, organization_id, kind, title, message, link, read_at, email_requested,
  email_status NONE|QUEUED|SENT|FAILED|SKIPPED, created_at)` and `notification_delivery_attempts(id,
  notification_id NULL, kind, channel, status SENT|FAILED, error_class, provider_message_id, attempted_at,
  organization_id)`. Direct secret-bearing emails (OTP, reset, invitation) record attempts with
  `notification_id NULL` and no recipient.
- **Delivery**: `NotificationsService.notify(em, input)` inserts the notification in the caller's transaction and,
  if email is requested and allowed, enqueues `notification.email` (idempotency key = notification id). The handler
  skips if `email_status = SENT` (no duplicates), renders `EmailTemplates.accountUpdate` (generic text + link),
  sends, records the attempt, and throws a classified error for retry/terminal handling. Max 5 attempts.
- **Consent**: optional kinds (`task.assigned`) consult `ConsentPolicyService.evaluate(…, 'communications.optional')`;
  if not allowed the email status is `SKIPPED` (in-app still created).
- **Messages** are written by CareNexus (fixed strings), never from user input or clinical text; titles of care plans
  are not included.
- **Dashboards** are SQL aggregates over local tables (assignments, care plan references and status projections,
  onboarding cases, invitations, outbox, notifications, memberships) — no FHIR calls, no fabricated metrics.
- **Activity**: audit events filtered by action allowlists and scope (organization for coordinators; assigned patients
  for clinicians, via `resource_id` or `metadata.patientProfileId`). Each item carries the patient display name for
  linking (staff are authorized to see it).
- **Policies**: `organization.dashboard.read` (ADMIN), `coordination.dashboard.read` (COORDINATOR),
  `clinical.dashboard.read` (CLINICIAN), `organization.notifications.read` (ADMIN).
