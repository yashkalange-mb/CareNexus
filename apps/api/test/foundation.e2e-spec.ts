import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './support/app';

describe('Application foundation (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('serves liveness without authentication', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('reports readiness with only check names and states', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health/readiness').expect(200);
    expect(res.body.status).toBe('ready');
    expect(res.body.checks.database).toBe('up');
    expect(JSON.stringify(res.body)).not.toMatch(/postgres|localhost|password/i);
  });

  it('returns the standard error envelope for unknown routes', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/does-not-exist').expect(404);
    expect(res.body).toMatchObject({ statusCode: 404, code: 'NOT_FOUND', message: 'Resource not found' });
    expect(res.body.correlationId).toEqual(expect.any(String));
  });

  it('echoes a valid correlation id and replaces a malformed one', async () => {
    const id = '4f1d7c1e-8a9b-4c2d-9e3f-0a1b2c3d4e5f';
    const ok = await request(app.getHttpServer()).get('/api/v1/health').set('X-Correlation-Id', id);
    expect(ok.headers['x-correlation-id']).toBe(id);
    const bad = await request(app.getHttpServer()).get('/api/v1/health').set('X-Correlation-Id', '<script>');
    expect(bad.headers['x-correlation-id']).not.toBe('<script>');
    expect(bad.headers['x-correlation-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('rejects oversized JSON bodies with 413', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ blob: 'x'.repeat(200 * 1024) }));
    expect(res.status).toBe(413);
    expect(res.body.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('sends security headers', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('serves the OpenAPI document outside production', async () => {
    const res = await request(app.getHttpServer()).get('/api/docs/openapi.json').expect(200);
    expect(res.body.info.title).toBe('CareNexus API');
  });
});
