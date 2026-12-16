import type { DataSource } from 'typeorm';
import { HealthService, IntegrationHealthProbe } from './health.service';

const dataSource = (query: () => Promise<unknown>) => ({ query }) as unknown as DataSource;

describe('HealthService.readiness', () => {
  it('is ready when the database answers', async () => {
    const svc = new HealthService(dataSource(async () => [{ '?column?': 1 }]));
    await expect(svc.readiness()).resolves.toEqual({ status: 'ready', checks: { database: 'up' } });
  });

  it('is not ready when the database fails and exposes no error detail', async () => {
    const svc = new HealthService(
      dataSource(async () => {
        throw new Error('connect ECONNREFUSED 10.0.0.5:5432 password authentication failed');
      }),
    );
    const report = await svc.readiness();
    expect(report).toEqual({ status: 'not_ready', checks: { database: 'down' } });
    expect(JSON.stringify(report)).not.toContain('ECONNREFUSED');
  });

  it('reports integration probes without failing readiness', async () => {
    const probe: IntegrationHealthProbe = { name: 'fhir', check: async () => Promise.reject(new Error('boom')) };
    const svc = new HealthService(
      dataSource(async () => []),
      [probe],
    );
    await expect(svc.readiness()).resolves.toEqual({ status: 'ready', checks: { database: 'up', fhir: 'degraded' } });
  });
});
