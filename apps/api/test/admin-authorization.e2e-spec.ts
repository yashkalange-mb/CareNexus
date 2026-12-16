import type { NestExpressApplication } from '@nestjs/platform-express';
import { createTestApp } from './support/app';
import { TestClient } from './support/client';
import { Fixtures } from './support/fixtures';

describe('Authorization & organization isolation — administration (e2e)', () => {
  let app: NestExpressApplication;
  let fx: Fixtures;
  let orgA: string;
  let orgB: string;

  beforeAll(async () => {
    app = await createTestApp();
    fx = new Fixtures(app);
    orgA = await fx.organization('Alpha');
    orgB = await fx.organization('Beta');
  });
  afterAll(async () => app.close());

  it('an account without membership is forbidden from organization endpoints', async () => {
    const user = await fx.user([], 'loner');
    const client = new TestClient(app);
    await client.login(user.email, user.password).expect(200);
    const res = await client.get(`/admin/users?organizationId=${orgA}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('a patient cannot call administrator endpoints and the denial is audited', async () => {
    const patient = await fx.loggedIn(orgA, 'PATIENT');
    const res = await patient.client.get(`/admin/users?organizationId=${orgA}`);
    expect(res.status).toBe(403);
    const [event] = await fx.db.query(
      `SELECT * FROM audit_events WHERE action = 'authorization.denied' AND actor_user_id = $1 ORDER BY occurred_at DESC LIMIT 1`,
      [patient.id],
    );
    expect(event).toMatchObject({ outcome: 'DENIED', organization_id: orgA });
  });

  it('admin lists users of their organization with pagination', async () => {
    const admin = await fx.loggedIn(orgA, 'ADMIN');
    await fx.user([{ organizationId: orgA, role: 'CLINICIAN' }], 'clin');
    const res = await admin.client.get(`/admin/users?organizationId=${orgA}&pageSize=2&page=1`).expect(200);
    expect(res.body.items.length).toBeLessThanOrEqual(2);
    expect(res.body.total).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('admin of org A cannot list or manage org B users', async () => {
    const admin = await fx.loggedIn(orgA, 'ADMIN');
    const userB = await fx.user([{ organizationId: orgB, role: 'CLINICIAN' }], 'clinb');
    await admin.client.get(`/admin/users?organizationId=${orgB}`).expect(403);
    // Using its own organization id does not help: the target is not a member there.
    const res = await admin.client.patch(`/admin/users/${userB.id}/status`, {
      organizationId: orgA,
      status: 'DISABLED',
      reason: 'test',
    });
    expect(res.status).toBe(404);
  });

  it('admin disables a member: sessions stop working and the change is audited', async () => {
    const admin = await fx.loggedIn(orgA, 'ADMIN');
    const clinician = await fx.loggedIn(orgA, 'CLINICIAN');
    await clinician.client.get('/auth/me').expect(200);
    const res = await admin.client.patch(`/admin/users/${clinician.id}/status`, {
      organizationId: orgA,
      status: 'DISABLED',
      reason: 'left org',
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('DISABLED');
    await clinician.client.get('/auth/me').expect(401);
    expect((await new TestClient(app).login(clinician.email, clinician.password)).status).toBe(401);
    const [event] = await fx.db.query(
      `SELECT * FROM audit_events WHERE action = 'user.status_changed' AND resource_id = $1`,
      [clinician.id],
    );
    expect(event).toMatchObject({
      actor_user_id: admin.id,
      organization_id: orgA,
      resource_type: 'User',
      outcome: 'SUCCESS',
    });
    expect(event.correlation_id).toEqual(expect.any(String));
  });

  it('admin cannot disable themself', async () => {
    const admin = await fx.loggedIn(orgA, 'ADMIN');
    await admin.client
      .patch(`/admin/users/${admin.id}/status`, { organizationId: orgA, status: 'DISABLED', reason: 'oops' })
      .expect(403);
  });

  it('admin cannot grant themself roles (no self-escalation) and the attempt is audited', async () => {
    const admin = await fx.loggedIn(orgA, 'ADMIN');
    const res = await admin.client.post(`/admin/organizations/${orgA}/memberships`, {
      email: admin.email,
      role: 'CLINICIAN',
    });
    expect(res.status).toBe(403);
    const [event] = await fx.db.query(
      `SELECT * FROM audit_events WHERE action = 'membership.granted' AND actor_user_id = $1 AND outcome = 'DENIED'`,
      [admin.id],
    );
    expect(event).toBeDefined();
  });

  it('granting a role is audited and rotates the target sessions', async () => {
    const admin = await fx.loggedIn(orgA, 'ADMIN');
    const staff = await fx.loggedIn(orgA, 'COORDINATOR', 'staff');
    const res = await admin.client.post(`/admin/organizations/${orgA}/memberships`, {
      email: staff.email,
      role: 'CLINICIAN',
    });
    expect(res.status).toBe(201);
    await staff.client.get('/auth/me').expect(401);
    const relogin = new TestClient(app);
    const me = await relogin.login(staff.email, staff.password).expect(200);
    expect(me.body.memberships.map((m: { role: string }) => m.role).sort()).toEqual(['CLINICIAN', 'COORDINATOR']);

    await admin.client.delete(`/admin/memberships/${res.body.id}`).expect(204);
    const events = await fx.db.query(
      `SELECT action FROM audit_events WHERE resource_id = $1 AND action LIKE 'membership.%' AND outcome = 'SUCCESS'`,
      [staff.id],
    );
    expect(events.map((e: { action: string }) => e.action).sort()).toEqual([
      'membership.granted',
      'membership.revoked',
    ]);
  });

  it('memberships of another organization cannot be revoked (indistinguishable from not found)', async () => {
    const adminA = await fx.loggedIn(orgA, 'ADMIN');
    await fx.user([{ organizationId: orgB, role: 'CLINICIAN' }], 'bclin');
    const [membership] = await fx.db.query(
      `SELECT id FROM organization_memberships WHERE organization_id = $1 LIMIT 1`,
      [orgB],
    );
    await adminA.client.delete(`/admin/memberships/${membership.id}`).expect(404);
  });

  it('only administrators read the audit log, scoped to their organization', async () => {
    const admin = await fx.loggedIn(orgA, 'ADMIN');
    const clinician = await fx.loggedIn(orgA, 'CLINICIAN');
    await clinician.client.get(`/admin/audit-events?organizationId=${orgA}`).expect(403);
    await admin.client.get(`/admin/audit-events?organizationId=${orgB}`).expect(403);
    const res = await admin.client.get(`/admin/audit-events?organizationId=${orgA}&pageSize=50`).expect(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    for (const e of res.body.items) {
      const inOrg = e.organizationId === orgA || e.organizationId === null;
      expect(inOrg).toBe(true);
    }
  });

  it('validates query parameters and rejects unknown ones', async () => {
    const admin = await fx.loggedIn(orgA, 'ADMIN');
    await admin.client.get(`/admin/users?organizationId=not-a-uuid`).expect(400);
    await admin.client.get(`/admin/users?organizationId=${orgA}&isAdmin=true`).expect(400);
    await admin.client.get(`/admin/users?organizationId=${orgA}&pageSize=1000`).expect(400);
  });
});
