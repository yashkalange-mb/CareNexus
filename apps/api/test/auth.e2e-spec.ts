import type { NestExpressApplication } from '@nestjs/platform-express';
import { createTestApp } from './support/app';
import { TestClient } from './support/client';
import { Fixtures, syntheticEmail, TEST_PASSWORD } from './support/fixtures';

describe('Authentication & identity (e2e)', () => {
  let app: NestExpressApplication;
  let fx: Fixtures;

  beforeAll(async () => {
    app = await createTestApp();
    fx = new Fixtures(app);
  });
  afterAll(async () => app.close());

  const register = (client: TestClient, email: string, extra: object = {}) =>
    client.post('/auth/register', {
      fullName: 'Synthetic Person',
      email,
      password: TEST_PASSWORD,
      acceptTerms: true,
      ...extra,
    });

  describe('registration', () => {
    it('creates a pending account without memberships and emails a code', async () => {
      const client = new TestClient(app);
      const email = syntheticEmail('reg');
      const res = await register(client, `  ${email.toUpperCase()} `);
      expect(res.status).toBe(202);
      expect(res.body.message).toMatch(/If the details are valid/);
      const [user] = await fx.db.query(`SELECT id, status, password_hash FROM users WHERE email = $1`, [email]);
      expect(user.status).toBe('PENDING_VERIFICATION');
      expect(user.password_hash).toMatch(/^\$argon2id\$/);
      const [{ count }] = await fx.db.query(
        `SELECT count(*)::int AS count FROM organization_memberships WHERE user_id = $1`,
        [user.id],
      );
      expect(count).toBe(0);
      expect(fx.latestOtp(email)).toMatch(/^\d{6}$/);
      const [challenge] = await fx.db.query(`SELECT code_hash FROM email_verification_challenges WHERE user_id = $1`, [
        user.id,
      ]);
      expect(challenge.code_hash).not.toContain(fx.latestOtp(email));
    });

    it('returns the identical generic response for an existing email and creates no duplicate', async () => {
      const client = new TestClient(app);
      const existing = await fx.user();
      const res = await register(client, existing.email.toUpperCase());
      expect(res.status).toBe(202);
      expect(res.body.message).toMatch(/If the details are valid/);
      const [{ count }] = await fx.db.query(`SELECT count(*)::int AS count FROM users WHERE email = $1`, [
        existing.email,
      ]);
      expect(count).toBe(1);
    });

    it('rejects attempts to self-assign a role or organization', async () => {
      const client = new TestClient(app);
      const email = syntheticEmail('escalate');
      const res = await register(client, email, { role: 'ADMIN' });
      expect(res.status).toBe(400);
      expect(res.body.details).toEqual([{ path: 'role', issue: 'object.unknown' }]);
      expect(JSON.stringify(res.body)).not.toContain('ADMIN');
      const [{ count }] = await fx.db.query(`SELECT count(*)::int AS count FROM users WHERE email = $1`, [email]);
      expect(count).toBe(0);
    });

    it('requires accepting the terms and a compliant password', async () => {
      const client = new TestClient(app);
      expect((await register(client, syntheticEmail(), { acceptTerms: false })).status).toBe(400);
      expect((await register(client, syntheticEmail(), { password: 'short1' })).status).toBe(400);
      expect((await register(client, syntheticEmail(), { password: 'a1'.repeat(70) })).status).toBe(400);
    });
  });

  describe('email verification', () => {
    async function pendingUser() {
      const client = new TestClient(app);
      const email = syntheticEmail('verify');
      await register(client, email).expect(202);
      return { client, email };
    }

    it('activates the account with the correct code and rejects reuse', async () => {
      const { client, email } = await pendingUser();
      const code = fx.latestOtp(email);
      await client.post('/auth/verify-email', { email, code }).expect(200);
      const [user] = await fx.db.query(`SELECT status, email_verified_at FROM users WHERE email = $1`, [email]);
      expect(user.status).toBe('ACTIVE');
      expect(user.email_verified_at).not.toBeNull();
      const reuse = await client.post('/auth/verify-email', { email, code });
      expect(reuse.status).toBe(400);
      expect(reuse.body.code).toBe('VERIFICATION_FAILED');
    });

    it('rejects an expired code', async () => {
      const { client, email } = await pendingUser();
      const code = fx.latestOtp(email);
      await fx.db.query(
        `UPDATE email_verification_challenges SET expires_at = now() - interval '1 minute'
          WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
        [email],
      );
      const res = await client.post('/auth/verify-email', { email, code });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VERIFICATION_FAILED');
    });

    it('locks the challenge after 5 wrong attempts, even for the correct code', async () => {
      const { client, email } = await pendingUser();
      const code = fx.latestOtp(email);
      const wrong = code === '000000' ? '111111' : '000000';
      for (let i = 0; i < 5; i++) await client.post('/auth/verify-email', { email, code: wrong }).expect(400);
      await client.post('/auth/verify-email', { email, code }).expect(400);
      const [user] = await fx.db.query(`SELECT status FROM users WHERE email = $1`, [email]);
      expect(user.status).toBe('PENDING_VERIFICATION');
    });

    it('supersedes older codes when a new one is requested', async () => {
      const { client, email } = await pendingUser();
      const first = fx.latestOtp(email);
      await client.post('/auth/resend-verification', { email }).expect(202);
      const second = fx.latestOtp(email);
      if (first !== second) await client.post('/auth/verify-email', { email, code: first }).expect(400);
      await client.post('/auth/verify-email', { email, code: second }).expect(200);
    });

    it('answers resend generically for unknown emails and sends nothing', async () => {
      const client = new TestClient(app);
      const email = syntheticEmail('nobody');
      const res = await client.post('/auth/resend-verification', { email });
      expect(res.status).toBe(202);
      expect(fx.mailbox.latestFor(email)).toBeUndefined();
    });

    it('limits codes to 5 per hour per account', async () => {
      const { client, email } = await pendingUser();
      for (let i = 0; i < 6; i++) await client.post('/auth/resend-verification', { email }).expect(202);
      const [{ count }] = await fx.db.query(
        `SELECT count(*)::int AS count FROM email_verification_challenges WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
        [email],
      );
      expect(count).toBe(5);
    });
  });

  describe('login, sessions and logout', () => {
    it('logs in with an HttpOnly session cookie and returns no credential material', async () => {
      const user = await fx.user();
      const client = new TestClient(app);
      const res = await client.login(user.email, user.password);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: user.id, email: user.email, status: 'ACTIVE' });
      expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
      const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('carenexus.sid='))!;
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Lax/);
      expect(cookie).toMatch(/Path=\/api/);
      await client.get('/auth/me').expect(200);
    });

    it('rotates the session id on login (no fixation)', async () => {
      const user = await fx.user();
      const client = new TestClient(app);
      const pre = await client.agent.get('/api/v1/auth/csrf');
      const before = (pre.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('carenexus.sid='));
      const res = await client.login(user.email, user.password);
      const after = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('carenexus.sid='));
      expect(before).toBeDefined();
      expect(after?.split(';')[0]).not.toBe(before?.split(';')[0]);
    });

    it('uses one generic error for wrong password and unknown email', async () => {
      const user = await fx.user();
      const client = new TestClient(app);
      const wrong = await client.login(user.email, 'Wrong-password-1');
      const unknown = await client.login(syntheticEmail('ghost'), 'Wrong-password-1');
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
      expect(wrong.body.message).toBe(unknown.body.message);
    });

    it('rejects pending accounts with the generic error and re-sends a code', async () => {
      const client = new TestClient(app);
      const email = syntheticEmail('pending');
      await register(client, email).expect(202);
      const res = await client.login(email, TEST_PASSWORD);
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('INVALID_CREDENTIALS');
    });

    it('locks the account for 15 minutes after 5 failures', async () => {
      const user = await fx.user();
      const client = new TestClient(app);
      for (let i = 0; i < 5; i++)
        await client.login(user.email, 'Wrong-password-1').then((r) => expect(r.status).toBe(401));
      const res = await client.login(user.email, user.password);
      expect(res.status).toBe(401);
      const [row] = await fx.db.query(`SELECT locked_until > now() AS locked FROM users WHERE id = $1`, [user.id]);
      expect(row.locked).toBe(true);
    });

    it('requires a session on protected endpoints', async () => {
      const res = await new TestClient(app).get('/auth/me');
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHENTICATED');
    });

    it('rejects state-changing requests without a CSRF token', async () => {
      const user = await fx.user();
      const client = new TestClient(app);
      await client.login(user.email, user.password);
      const res = await client.agent
        .post('/api/v1/auth/change-password')
        .send({ currentPassword: 'x', newPassword: 'y' });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('CSRF_INVALID');
      const anonymous = await new TestClient(app).agent
        .post('/api/v1/auth/login')
        .send({ email: user.email, password: user.password });
      expect(anonymous.status).toBe(403);
    });

    it('logout destroys the session; replaying the old cookie fails', async () => {
      const user = await fx.user();
      const client = new TestClient(app);
      const login = await client.login(user.email, user.password);
      const cookie = (login.headers['set-cookie'] as unknown as string[])
        .find((c) => c.startsWith('carenexus.sid='))!
        .split(';')[0];
      await client.logout().then((r) => expect(r.status).toBe(204));
      await client.get('/auth/me').expect(401);
      const replay = await new TestClient(app).agent.get('/api/v1/auth/me').set('Cookie', cookie);
      expect(replay.status).toBe(401);
    });

    it('expires sessions after the absolute lifetime', async () => {
      const user = await fx.user();
      const client = new TestClient(app);
      await client.login(user.email, user.password);
      await fx.db.query(
        `UPDATE user_sessions SET sess = jsonb_set(sess::jsonb, '{authenticatedAt}', '0')::json WHERE sess->>'userId' = $1`,
        [user.id],
      );
      await client.get('/auth/me').expect(401);
    });

    it('disabling an account invalidates its existing sessions immediately', async () => {
      const user = await fx.user();
      const client = new TestClient(app);
      await client.login(user.email, user.password);
      await client.get('/auth/me').expect(200);
      await fx.db.query(`UPDATE users SET status = 'DISABLED' WHERE id = $1`, [user.id]);
      await client.get('/auth/me').expect(401);
    });
  });

  describe('password recovery', () => {
    it('responds generically for unknown emails', async () => {
      const email = syntheticEmail('unknown');
      const res = await new TestClient(app).post('/auth/forgot-password', { email });
      expect(res.status).toBe(202);
      expect(fx.mailbox.latestFor(email)).toBeUndefined();
    });

    it('resets the password once, revokes sessions, and rejects token reuse', async () => {
      const user = await fx.user();
      const other = new TestClient(app);
      await other.login(user.email, user.password);

      const client = new TestClient(app);
      await client.post('/auth/forgot-password', { email: user.email }).expect(202);
      const token = fx.latestResetToken(user.email);
      const [stored] = await fx.db.query(`SELECT token_hash FROM password_reset_tokens WHERE user_id = $1`, [user.id]);
      expect(stored.token_hash).not.toContain(token);

      const newPassword = 'Brand-new-pass-2026';
      await client.post('/auth/reset-password', { token, newPassword }).expect(200);
      await other.get('/auth/me').expect(401);
      expect((await new TestClient(app).login(user.email, user.password)).status).toBe(401);
      expect((await new TestClient(app).login(user.email, newPassword)).status).toBe(200);

      const reuse = await client.post('/auth/reset-password', { token, newPassword: 'Another-pass-2026' });
      expect(reuse.status).toBe(400);
      expect(reuse.body.code).toBe('RESET_TOKEN_INVALID');
      expect(fx.mailbox.latestFor(user.email, 'password was changed')).toBeDefined();
    });

    it('rejects unknown and expired tokens', async () => {
      const user = await fx.user();
      const client = new TestClient(app);
      const bogus = await client.post('/auth/reset-password', {
        token: 'A'.repeat(43),
        newPassword: 'Brand-new-pass-2026',
      });
      expect(bogus.body.code).toBe('RESET_TOKEN_INVALID');
      await client.post('/auth/forgot-password', { email: user.email }).expect(202);
      const token = fx.latestResetToken(user.email);
      await fx.db.query(
        `UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute' WHERE user_id = $1`,
        [user.id],
      );
      const expired = await client.post('/auth/reset-password', { token, newPassword: 'Brand-new-pass-2026' });
      expect(expired.body.code).toBe('RESET_TOKEN_INVALID');
    });
  });

  describe('password change', () => {
    it('requires the current password and keeps only the current session', async () => {
      const user = await fx.user();
      const a = new TestClient(app);
      const b = new TestClient(app);
      await a.login(user.email, user.password);
      await b.login(user.email, user.password);
      const bad = await a.post('/auth/change-password', {
        currentPassword: 'Wrong-password-9',
        newPassword: 'Changed-pass-2026',
      });
      expect(bad.status).toBe(401);
      await a
        .post('/auth/change-password', { currentPassword: user.password, newPassword: 'Changed-pass-2026' })
        .expect(200);
      await a.get('/auth/me').expect(200);
      await b.get('/auth/me').expect(401);
    });
  });

  describe('audit', () => {
    it('records failed logins without the email or password', async () => {
      const user = await fx.user();
      await new TestClient(app).login(user.email, 'Wrong-password-1');
      const [event] = await fx.db.query(
        `SELECT * FROM audit_events WHERE action = 'auth.login' AND resource_id = $1 ORDER BY occurred_at DESC LIMIT 1`,
        [user.id],
      );
      expect(event.outcome).toBe('FAILURE');
      expect(event.correlation_id).toEqual(expect.any(String));
      expect(JSON.stringify(event)).not.toContain(user.email);
      expect(JSON.stringify(event)).not.toContain('Wrong-password-1');
    });

    it('cannot be updated or deleted', async () => {
      const [event] = await fx.db.query(`SELECT id FROM audit_events LIMIT 1`);
      await expect(
        fx.db.query(`UPDATE audit_events SET action = 'tampered' WHERE id = $1`, [event.id]),
      ).rejects.toThrow(/append-only/);
      await expect(fx.db.query(`DELETE FROM audit_events WHERE id = $1`, [event.id])).rejects.toThrow(/append-only/);
    });
  });
});
