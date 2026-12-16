# Tasks

## 1. Notifications

- [x] 1.1 Migration for notifications and delivery attempts; verify run/revert
- [x] 1.2 NotificationsService, email outbox handler with attempt tracking and consent check; verify e2e transient retry, no duplicate send, consent skip
- [x] 1.3 Notification endpoints (mine, read) and admin delivery status; verify e2e isolation and admin-only
- [x] 1.4 Workflow triggers (review, activation, plan activation, task assigned, re-consent); verify e2e

## 2. Dashboards and activity

- [x] 2.1 Clinician, coordinator, admin dashboard endpoints; verify e2e scoping and 403s
- [x] 2.2 Activity feed endpoint; verify e2e clinician scope

## 3. Web

- [x] 3.1 Dashboards for all roles, notifications page, admin pages (users & roles, organizations, notifications, audit, health), coordinator activity; verify Vitest tests for dashboards and role navigation
