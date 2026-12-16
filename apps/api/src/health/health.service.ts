import { Inject, Injectable, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export type IntegrationHealth = 'disabled' | 'ok' | 'degraded';

/** Implemented by integrations that want to appear in readiness output (never fails readiness). */
export interface IntegrationHealthProbe {
  readonly name: string;
  check(): Promise<IntegrationHealth>;
}
export const INTEGRATION_HEALTH_PROBES = Symbol('INTEGRATION_HEALTH_PROBES');

export interface ReadinessReport {
  status: 'ready' | 'not_ready';
  checks: Record<string, 'up' | 'down' | IntegrationHealth>;
}

const DB_TIMEOUT_MS = 2000;

@Injectable()
export class HealthService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Optional() @Inject(INTEGRATION_HEALTH_PROBES) private readonly probes: IntegrationHealthProbe[] = [],
  ) {}

  async readiness(): Promise<ReadinessReport> {
    const database = await this.pingDatabase();
    const checks: ReadinessReport['checks'] = { database };
    for (const probe of this.probes) {
      checks[probe.name] = await probe.check().catch((): IntegrationHealth => 'degraded');
    }
    return { status: database === 'up' ? 'ready' : 'not_ready', checks };
  }

  private async pingDatabase(): Promise<'up' | 'down'> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.dataSource.query('SELECT 1'),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('timeout')), DB_TIMEOUT_MS);
        }),
      ]);
      return 'up';
    } catch {
      return 'down';
    } finally {
      clearTimeout(timer);
    }
  }
}
