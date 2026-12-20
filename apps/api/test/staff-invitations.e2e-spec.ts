import type { NestExpressApplication } from '@nestjs/platform-express';
import { createTestApp } from './support/app';
import { TestClient } from './support/client';
import { Fixtures, syntheticEmail, TEST_PASSWORD } from './support/fixtures';

describe('Clinician (staff) invitations (e2e)', () => {
  let app: NestExpressApplication;
  let fx: Fixtures;
  let orgA: string;
  let orgB: string;
  let admin: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let coordinator: Awaited<ReturnType<Fixtures['loggedIn']>>;

  beforeAll(async () => {
    app = await createTestApp();
    fx = new Fixtures(app);
    orgA = await fx.organization('Alpha');
    orgB = await fx.organization('Beta');
    admin = await fx.loggedIn(orgA, 'ADMIN');
    coordinator = await fx.loggedIn(orgA, 'COORDINATOR');
  });
  afterAll(async () => app.close());

  const invite = (client: TestClient, organizationId = orgA, email = syntheticEmail('clin')) =>
    client.post('/staff-invitations', { organizationId, givenName: 'Synthetic', familyName: 'Clinician', email });

  const rolesOf = async (email: string) =>
    fx.db.query(
      `SELECT m.role, m.organization_id FROM organization_memberships m JOIN users u ON u.id = m.user_id
        WHERE u.email = $1 AND m.status = 'ACTIVE' ORDER BY m.role`,
      [email],
    );

  it('admins and coordinators invite clinicians; token is not returned; audited', async () => {
    for (const inviter of [admin, coordinator]) {
      const email = syntheticEmail('clin');
      const res = await invite(inviter.client, orgA, email).expect(201);
      expect(res.body).toMatchObject({
        role: 'CLINICIAN',
        status: 'PENDING',
        deliveryStatus: 'SENT',
        email,
        name: 'Synthetic Clinician',
      });
      expect(JSON.stringify(res.body)).not.toMatch(/token/i);
      expect(fx.mailbox.latestFor(email, 'invited')?.text).toContain('/invitations/staff/accept#token=');
      const [event] = await fx.db.query(
        `SELECT actor_user_id FROM audit_events WHERE action = 'staff_invitation.created' AND resource_id = $1`,
        [res.body.id],
      );
      expect(event.actor_user_id).toBe(inviter.id);
    }
    const list = await coordinator.client.get(`/staff-invitations?organizationId=${orgA}`).expect(200);
    expect(list.body.total).toBeGreaterThanOrEqual(2);
  });

  it('rejects inviters without permission and roles other than CLINICIAN', async () => {
    const clinician = await fx.loggedIn(orgA, 'CLINICIAN');
    const patient = await fx.loggedIn(orgA, 'PATIENT');
    const adminB = await fx.loggedIn(orgB, 'ADMIN');
    await invite(clinician.client).expect(403);
    await invite(patient.client).expect(403);
    await invite(adminB.client, orgA).expect(403);
    const escalate = await coordinator.client.post('/staff-invitations', {
      organizationId: orgA,
      role: 'ADMIN',
      givenName: 'Synthetic',
      familyName: 'Escalation',
      email: syntheticEmail('esc'),
    });
    expect(escalate.status).toBe(400);
  });

  it('refuses duplicates: an open invitation or an existing clinician membership', async () => {
    const email = syntheticEmail('dup');
    await invite(coordinator.client, orgA, email).expect(201);
    expect((await invite(coordinator.client, orgA, email)).status).toBe(409);
    const existing = await fx.user([{ organizationId: orgA, role: 'CLINICIAN' }], 'existingclin');
    expect((await invite(coordinator.client, orgA, existing.email)).status).toBe(409);
  });

  it('new account: accept → verify email → CLINICIAN membership in the inviting organization only', async () => {
    const email = syntheticEmail('newclin');
    await invite(admin.client, orgA, email).expect(201);
    const anon = new TestClient(app);
    const token = fx.latestInvitationToken(email);
    const inspected = await anon.post('/staff-invitations/inspect', { token }).expect(200);
    expect(inspected.body).toMatchObject({
      organizationName: 'Synthetic Alpha',
      givenName: 'Synthetic',
      role: 'CLINICIAN',
      accountExists: false,
    });
    expect(inspected.body.email).not.toBe(email);
    // A patient-invitation endpoint must not accept a staff token.
    expect((await anon.post('/invitations/inspect', { token })).status).toBe(400);

    const res = await anon
      .post('/staff-invitations/accept', { token, password: TEST_PASSWORD, acceptTerms: true })
      .expect(200);
    expect(res.body).toEqual({ role: 'CLINICIAN', requiresEmailVerification: true, email });
    await anon.post('/auth/verify-email', { email, code: fx.latestOtp(email) }).expect(200);
    await anon.login(email, TEST_PASSWORD).expect(200);
    expect(await rolesOf(email)).toEqual([{ role: 'CLINICIAN', organization_id: orgA }]);

    const reuse = await new TestClient(app).post('/staff-invitations/accept', {
      token,
      password: TEST_PASSWORD,
      acceptTerms: true,
    });
    expect(reuse.body.code).toBe('INVITATION_INVALID');
  });

  it('existing account must sign in first, then gains the CLINICIAN role', async () => {
    const existing = await fx.user([{ organizationId: orgB, role: 'CLINICIAN' }], 'multiorg');
    await invite(coordinator.client, orgA, existing.email).expect(201);
    const token = fx.latestInvitationToken(existing.email);
    const client = new TestClient(app);
    expect((await client.post('/staff-invitations/accept', { token })).status).toBe(409);
    await client.login(existing.email, existing.password).expect(200);
    await client.post('/staff-invitations/accept', { token }).expect(200);
    expect(await rolesOf(existing.email)).toEqual(
      expect.arrayContaining([
        { role: 'CLINICIAN', organization_id: orgA },
        { role: 'CLINICIAN', organization_id: orgB },
      ]),
    );
  });

  it('refuses acceptance by a signed-in user with a different email', async () => {
    const email = syntheticEmail('target');
    await invite(coordinator.client, orgA, email).expect(201);
    const other = await fx.user([], 'other');
    const client = new TestClient(app);
    await client.login(other.email, other.password).expect(200);
    await client.post('/staff-invitations/accept', { token: fx.latestInvitationToken(email) }).expect(403);
    expect(await rolesOf(other.email)).toEqual([]);
  });

  it('rejects expired, revoked and superseded tokens', async () => {
    const anon = new TestClient(app);
    const accept = (token: string) =>
      anon.post('/staff-invitations/accept', { token, password: TEST_PASSWORD, acceptTerms: true });

    const expiredEmail = syntheticEmail('expired');
    const expired = await invite(coordinator.client, orgA, expiredEmail).expect(201);
    await fx.db.query(`UPDATE staff_invitations SET expires_at = now() - interval '1 minute' WHERE id = $1`, [
      expired.body.id,
    ]);
    expect((await accept(fx.latestInvitationToken(expiredEmail))).body.code).toBe('INVITATION_INVALID');

    const revokedEmail = syntheticEmail('revoked');
    const revoked = await invite(coordinator.client, orgA, revokedEmail).expect(201);
    await coordinator.client.post(`/staff-invitations/${revoked.body.id}/revoke`).expect(200);
    expect((await accept(fx.latestInvitationToken(revokedEmail))).status).toBe(400);

    const resentEmail = syntheticEmail('resent');
    const original = await invite(admin.client, orgA, resentEmail).expect(201);
    const oldToken = fx.latestInvitationToken(resentEmail);
    const resent = await admin.client.post(`/staff-invitations/${original.body.id}/resend`).expect(201);
    expect(resent.body.id).not.toBe(original.body.id);
    expect((await accept(oldToken)).status).toBe(400);
    await accept(fx.latestInvitationToken(resentEmail)).then((r) => expect(r.status).toBe(200));
    const after = await admin.client.get(`/staff-invitations/${original.body.id}`).expect(200);
    expect(after.body.status).toBe('SUPERSEDED');
  });

  it('hides invitations of other organizations', async () => {
    const res = await invite(coordinator.client).expect(201);
    const adminB = await fx.loggedIn(orgB, 'ADMIN');
    await adminB.client.get(`/staff-invitations/${res.body.id}`).expect(404);
    await adminB.client.post(`/staff-invitations/${res.body.id}/revoke`).expect(404);
  });
});
