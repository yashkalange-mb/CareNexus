import './support/env-rate-limit';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createTestApp } from './support/app';
import { TestClient } from './support/client';

describe('Authentication rate limiting (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => app.close());

  it('responds 429 RATE_LIMITED after the per-minute limit', async () => {
    const client = new TestClient(app);
    await client.refreshCsrf();
    const statuses: number[] = [];
    for (let i = 0; i < 8; i++) {
      const res = await client.post('/auth/login', { email: 'nobody@example.test', password: 'Wrong-password-1' });
      statuses.push(res.status);
      if (res.status === 429) expect(res.body.code).toBe('RATE_LIMITED');
    }
    expect(statuses).toContain(429);
    expect(statuses.filter((s) => s === 401).length).toBeLessThanOrEqual(5);
  });

  it('does not rate-limit session plumbing used on every page load', async () => {
    const client = new TestClient(app);
    for (let i = 0; i < 12; i++) {
      expect((await client.agent.get('/api/v1/auth/csrf')).status).toBe(200);
      expect((await client.get('/auth/me')).status).toBe(401);
    }
  });
});
