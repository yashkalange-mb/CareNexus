/** Notifications, delivery tracking/retries, dashboards and activity feeds. FHIR flows use MockClient (test double). */
import { MockClient } from '@medplum/mock';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { EMAIL_PROVIDER, EmailDeliveryError } from '../src/notifications/providers/email-provider';
import { PreviewEmailProvider } from '../src/notifications/providers/preview-email.provider';
import { OutboxService } from '../src/outbox/outbox.service';
import { createTestApp } from './support/app';
import { Fixtures } from './support/fixtures';

describe('Notifications, dashboards and activity (e2e)', () => {
  let app: NestExpressApplication;
  let fx: Fixtures;
  let org: string;
  let coordinator: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let clinician: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let otherClinician: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let admin: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let patient: Awaited<ReturnType<Fixtures['onboardedPatient']>>;
  let otherPatient: Awaited<ReturnType<Fixtures['onboardedPatient']>>;
  const process = async () => {
    await fx.db.query(`UPDATE outbox_events SET next_attempt_at = now() WHERE status = 'PENDING'`);
    await app.get(OutboxService).processDue(200);
  };

  beforeAll(async () => {
    app = await createTestApp({ medplum: new MockClient() });
    fx = new Fixtures(app);
    org = await fx.organization('Notify');
    await fx.consentDocument(org, 'TREATMENT');
    await fx.consentDocument(org, 'COMMUNICATIONS', false);
    coordinator = await fx.loggedIn(org, 'COORDINATOR');
    clinician = await fx.loggedIn(org, 'CLINICIAN', 'dashclin');
    otherClinician = await fx.loggedIn(org, 'CLINICIAN', 'otherdash');
    admin = await fx.loggedIn(org, 'ADMIN');
    patient = await fx.onboardedPatient(org, coordinator.client, { label: 'Nora' });
    otherPatient = await fx.onboardedPatient(org, coordinator.client, { label: 'Omar' });
    await coordinator.client
      .post(`/patients/${patient.patientProfileId}/care-team`, {
        memberUserId: clinician.id,
        responsibility: 'PRIMARY_CLINICIAN',
        reason: 'Primary care',
      })
      .expect(201);
    await process();
  });
  afterAll(async () => app.close());

  it('workflow events create in-app notifications with tracked email delivery', async () => {
    const list = await patient.client.get('/notifications').expect(200);
    expect(list.body.items.map((n: { kind: string }) => n.kind)).toEqual(
      expect.arrayContaining(['onboarding.review_approved', 'onboarding.activated']),
    );
    expect(list.body.unread).toBeGreaterThanOrEqual(2);
    const attempts = await fx.db.query(
      `SELECT kind, status FROM notification_delivery_attempts WHERE organization_id = $1 AND kind = 'onboarding.activated'`,
      [org],
    );
    expect(attempts.length).toBeGreaterThanOrEqual(2);
    expect(attempts.every((a: { status: string }) => a.status === 'SENT')).toBe(true);
    const [row] = await fx.db.query(`SELECT * FROM notification_delivery_attempts LIMIT 1`);
    expect(Object.keys(row)).not.toEqual(expect.arrayContaining(['recipient', 'email', 'content']));
    const email = fx.mailbox.latestFor(patient.email, 'You have an update');
    expect(email?.subject).toBe('You have an update in CareNexus');
  });

  it('notifications are private to their owner', async () => {
    const mine = await patient.client.get('/notifications').expect(200);
    const id = mine.body.items[0].id;
    await otherPatient.client.get(`/notifications/${id}`).expect(404);
    await otherPatient.client.post(`/notifications/${id}/read`).expect(404);
    const read = await patient.client.post(`/notifications/${id}/read`).expect(200);
    expect(read.body.read).toBe(true);
  });

  it('plan activation and patient tasks notify; optional emails respect communications consent', async () => {
    const plan = (
      await clinician.client
        .post('/care-plans', { patientProfileId: patient.patientProfileId, title: 'Notify plan' })
        .expect(201)
    ).body;
    await clinician.client.post(`/care-plans/${plan.id}/activate`).expect(200);
    await clinician.client
      .post(`/care-plans/${plan.id}/tasks`, { description: 'Synthetic task', priority: 'routine', owner: 'PATIENT' })
      .expect(201);
    const rows = await fx.db.query(
      `SELECT kind, email_status, link FROM notifications WHERE user_id = $1 AND kind IN ('carePlan.activated','task.assigned')`,
      [patient.userId],
    );
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'carePlan.activated',
          email_status: 'QUEUED',
          link: `/patient/care-plans/${plan.id}`,
        }),
        // COMMUNICATIONS consent was never accepted (optional document), so no email for the optional notice.
        expect.objectContaining({ kind: 'task.assigned', email_status: 'SKIPPED' }),
      ]),
    );
    expect(JSON.stringify(rows)).not.toContain('Notify plan');
  });

  it('retries a transient SMTP failure, records both attempts, and never sends twice', async () => {
    const provider = app.get(EMAIL_PROVIDER) as PreviewEmailProvider;
    const original = provider.send.bind(provider);
    let calls = 0;
    provider.send = async (m) => {
      calls += 1;
      if (calls === 1) throw new EmailDeliveryError(true, 'smtp_421');
      return original(m);
    };
    const [n] = await fx.db.query(
      `INSERT INTO notifications (user_id, organization_id, kind, title, message, email_requested, email_status) VALUES ($1, $2, 'test.retry', 'T', 'M', true, 'QUEUED') RETURNING id`,
      [patient.userId, org],
    );
    await fx.db.query(
      `INSERT INTO outbox_events (type, aggregate_type, aggregate_id, organization_id, idempotency_key, max_attempts) VALUES ('notification.email', 'Notification', $1, $2, $3, 5)`,
      [n.id, org, `notification.email:${n.id}`],
    );
    await process();
    await process();
    provider.send = original;
    const attempts = await fx.db.query(
      `SELECT status, error_class FROM notification_delivery_attempts WHERE notification_id = $1 ORDER BY attempted_at`,
      [n.id],
    );
    expect(attempts).toEqual([
      { status: 'FAILED', error_class: 'smtp_421' },
      { status: 'SENT', error_class: null },
    ]);
    expect((await fx.db.query(`SELECT email_status FROM notifications WHERE id = $1`, [n.id]))[0].email_status).toBe(
      'SENT',
    );
    // Re-processing a delivered notification sends nothing.
    await fx.db.query(`UPDATE outbox_events SET status = 'PENDING', next_attempt_at = now() WHERE aggregate_id = $1`, [
      n.id,
    ]);
    await process();
    expect(
      await fx.db.query(`SELECT status FROM notification_delivery_attempts WHERE notification_id = $1`, [n.id]),
    ).toHaveLength(2);
    expect(calls).toBeGreaterThanOrEqual(2);
  });

  it('dashboards are scoped and role-restricted', async () => {
    const clin = await clinician.client.get(`/dashboard/clinician?organizationId=${org}`).expect(200);
    expect(clin.body.assignedPatients).toBe(1);
    expect(clin.body.carePlansByStatus.ACTIVE).toBeGreaterThanOrEqual(1);
    expect(clin.body.openTasks.patient).toBeGreaterThanOrEqual(1);
    expect(
      (await otherClinician.client.get(`/dashboard/clinician?organizationId=${org}`).expect(200)).body.assignedPatients,
    ).toBe(0);

    const coord = await coordinator.client.get(`/dashboard/coordinator?organizationId=${org}`).expect(200);
    expect(coord.body.onboardingQueue.ACTIVE).toBe(2);
    expect(coord.body.activePatientsWithoutCareTeam).toBe(1);

    const adm = await admin.client.get(`/dashboard/admin?organizationId=${org}`).expect(200);
    expect(adm.body.membersByRole.PATIENT).toBe(2);
    expect(adm.body.fhir).toBe('ok');
    expect(JSON.stringify(adm.body)).not.toMatch(/Nora|Omar/);

    await patient.client.get(`/dashboard/coordinator?organizationId=${org}`).expect(403);
    await clinician.client.get(`/dashboard/admin?organizationId=${org}`).expect(403);
    await admin.client.get(`/dashboard/clinician?organizationId=${org}`).expect(403);
    await coordinator.client.get(`/admin/notifications?organizationId=${org}`).expect(403);
    const deliveries = await admin.client.get(`/admin/notifications?organizationId=${org}`).expect(200);
    expect(deliveries.body.total).toBeGreaterThan(0);
    expect(JSON.stringify(deliveries.body)).not.toContain('@example.test');
  });

  it('activity feeds are scoped: clinicians only see assigned patients', async () => {
    const coord = await coordinator.client.get(`/activity?organizationId=${org}&pageSize=100`).expect(200);
    const coordPatients = new Set(coord.body.items.map((i: { patientProfileId: string }) => i.patientProfileId));
    expect(coordPatients.has(otherPatient.patientProfileId)).toBe(true);
    const clin = await clinician.client.get(`/activity?organizationId=${org}&pageSize=100`).expect(200);
    expect(clin.body.items.length).toBeGreaterThan(0);
    expect(
      clin.body.items.every((i: { patientProfileId: string }) => i.patientProfileId === patient.patientProfileId),
    ).toBe(true);
    await patient.client.get(`/activity?organizationId=${org}`).expect(403);
  });
});
