import './support/env-trace-logs';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PassThrough } from 'node:stream';
import { logSink } from '../src/common/logging/logger.config';
import { createTestApp } from './support/app';
import { TestClient } from './support/client';
import { Fixtures, syntheticEmail, TEST_PASSWORD } from './support/fixtures';

describe('Operational logs exclude secrets and personal data (e2e)', () => {
  let app: NestExpressApplication;
  let fx: Fixtures;
  let output = '';

  beforeAll(async () => {
    const stream = new PassThrough();
    stream.on('data', (chunk: Buffer) => (output += chunk.toString()));
    logSink.stream = stream;
    app = await createTestApp();
    fx = new Fixtures(app);
  });
  afterAll(async () => {
    await app.close();
    logSink.stream = undefined;
  });

  it('auth flows produce logs without passwords, emails, OTPs, tokens or cookies', async () => {
    const client = new TestClient(app);
    const email = syntheticEmail('logcheck');
    await client
      .post('/auth/register', { fullName: 'Synthetic Logcheck', email, password: TEST_PASSWORD, acceptTerms: true })
      .expect(202);
    const otp = fx.latestOtp(email);
    await client.post('/auth/verify-email', { email, code: '000000' === otp ? '111111' : '000000' }).expect(400);
    await client.post('/auth/verify-email', { email, code: otp }).expect(200);
    const login = await client.login(email, TEST_PASSWORD).expect(200);
    const sessionCookie = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0].split('=')[1];
    await client.post('/auth/forgot-password', { email }).expect(202);
    const token = fx.latestResetToken(email);
    await client.post('/auth/reset-password', { token, newPassword: 'Another-pass-2026' }).expect(200);
    await client.get('/auth/me');

    // Sanity check that request and application logs were actually captured.
    expect(output).toContain('"path":"/api/v1/auth/login"');
    expect(output).toContain('Email handed to provider');
    for (const secret of [TEST_PASSWORD, 'Another-pass-2026', email, otp, token, sessionCookie, 'Synthetic Logcheck']) {
      expect(output).not.toContain(secret);
    }
    expect(output).not.toMatch(/set-cookie|x-csrf-token/i);
  });
});
