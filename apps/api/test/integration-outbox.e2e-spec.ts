import type { NestExpressApplication } from '@nestjs/platform-express';
import { OutboxService } from '../src/outbox/outbox.service';
import { createTestApp } from './support/app';
import { Fixtures } from './support/fixtures';

describe('Medplum integration status & outbox (e2e)', () => {
  let app: NestExpressApplication;
  let fx: Fixtures;
  let outbox: OutboxService;
  let org: string;
  const calls: Record<string, number> = {};

  beforeAll(async () => {
    app = await createTestApp();
    fx = new Fixtures(app);
    outbox = app.get(OutboxService);
    org = await fx.organization('Outbox');
    // Test-only handlers that simulate remote outcomes; they never touch Medplum.
    outbox.registerHandler('test.flaky', async (e) => {
      calls[e.id] = (calls[e.id] ?? 0) + 1;
      if (calls[e.id] === 1) throw Object.assign(new Error('timeout'), { retryable: true, errorClass: 'timeout' });
    });
    outbox.registerHandler('test.permanent', async () => {
      throw Object.assign(new Error('invalid'), { retryable: false, errorClass: 'invalid' });
    });
  });
  afterAll(async () => app.close());

  const enqueue = (type: string) =>
    fx.db.transaction(async (em) => {
      const aggregateId = (await em.query(`SELECT gen_random_uuid() AS id`))[0].id;
      await outbox.enqueue(em, { type, aggregateType: 'Test', aggregateId, organizationId: org });
      return aggregateId as string;
    });
  const eventFor = async (aggregateId: string) =>
    (await fx.db.query(`SELECT * FROM outbox_events WHERE aggregate_id = $1`, [aggregateId]))[0];

  it('readiness reports the FHIR integration as disabled without failing', async () => {
    const res = await fx.db.query('SELECT 1'); // database is up
    expect(res).toBeDefined();
    const client = (await fx.loggedIn(org, 'ADMIN')).client;
    const readiness = await client.get('/health/readiness').expect(200);
    expect(readiness.body.checks).toEqual({ database: 'up', fhir: 'disabled' });
  });

  it('retries a transient failure with backoff and then succeeds', async () => {
    const id = await enqueue('test.flaky');
    await outbox.processDue();
    let event = await eventFor(id);
    expect(event).toMatchObject({ status: 'PENDING', attempts: 1, last_error_class: 'timeout' });
    expect(new Date(event.next_attempt_at).getTime()).toBeGreaterThan(Date.now());
    await fx.db.query(`UPDATE outbox_events SET next_attempt_at = now() WHERE id = $1`, [event.id]);
    await outbox.processDue();
    event = await eventFor(id);
    expect(event).toMatchObject({ status: 'SUCCEEDED', attempts: 2 });
  });

  it('marks permanent failures FAILED and does not retry them automatically', async () => {
    const id = await enqueue('test.permanent');
    await outbox.processDue();
    const event = await eventFor(id);
    expect(event).toMatchObject({ status: 'FAILED', attempts: 1, last_error_class: 'invalid' });
    await outbox.processDue();
    expect((await eventFor(id)).attempts).toBe(1);
  });

  it('deduplicates enqueues of the same pending operation', async () => {
    const aggregateId = await enqueue('test.permanent.dedupe');
    await fx.db.transaction((em) =>
      outbox.enqueue(em, { type: 'test.permanent.dedupe', aggregateType: 'Test', aggregateId, organizationId: org }),
    );
    const [{ count }] = await fx.db.query(`SELECT count(*)::int AS count FROM outbox_events WHERE aggregate_id = $1`, [
      aggregateId,
    ]);
    expect(count).toBe(1);
  });

  it('administrators see integration health and can retry failed events; others cannot', async () => {
    const id = await enqueue('test.permanent');
    await outbox.processDue();
    const event = await eventFor(id);
    const admin = await fx.loggedIn(org, 'ADMIN');
    const clinician = await fx.loggedIn(org, 'CLINICIAN');

    await clinician.client.get(`/admin/integrations/health?organizationId=${org}`).expect(403);
    const health = await admin.client.get(`/admin/integrations/health?organizationId=${org}`).expect(200);
    expect(health.body.fhir).toBe('disabled');
    expect(health.body.outbox.failed.map((e: { id: string }) => e.id)).toContain(event.id);
    expect(JSON.stringify(health.body)).not.toContain('payload');

    const otherOrg = await fx.organization('Other');
    await admin.client.post(`/admin/integrations/outbox/${event.id}/retry`, { organizationId: otherOrg }).expect(403);
    await admin.client.post(`/admin/integrations/outbox/${event.id}/retry`, { organizationId: org }).expect(202);
    expect((await eventFor(id)).status).toBe('PENDING');
  });
});
