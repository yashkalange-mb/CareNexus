# Proposal

## Why

Workflows exist, but users need role-specific home screens built from real data, patients need to be told when
something needs their attention, administrators need operational visibility (users, notifications, audit,
integration health), and notification delivery must be tracked and retried safely.

## What Changes

- In-app notifications with optional email, delivered through the outbox with tracked attempts, bounded retries for
  transient failures, PHI-free subjects/bodies, and respect for COMMUNICATIONS consent on optional messages.
- Delivery-attempt tracking for direct (secret-bearing) emails too.
- Notification triggers: onboarding review outcomes, activation, care plan activation, new patient tasks, re-consent.
- Staff dashboards (clinician, coordinator, administrator) computed from PostgreSQL; scoped activity feeds.
- Administration pages: users and roles, organizations, invitations, consent documents, notification status, audit
  events, integration and application health.

Out of scope: SMS/push channels, scheduled due-date reminders (needs a due-date projection; documented), user
notification preferences beyond communication consent.

## Capabilities

### New Capabilities
- `email-notifications`: notification records, email delivery, attempts, retries and triggers.
- `administration`: administrator user/role/organization management screens and operational views.
- `role-portals`: role-specific dashboards and activity feeds built from authorized real data.

### Modified Capabilities

## Impact

Migration adding `notifications` and `notification_delivery_attempts`; notifications API; dashboard and activity
endpoints; web portals for all four roles.
