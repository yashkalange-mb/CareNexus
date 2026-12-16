import { Injectable } from '@nestjs/common';
import type { IntegrationHealth, IntegrationHealthProbe } from '../health/health.service';
import { MedplumGateway } from './medplum.gateway';

const CACHE_MS = 30_000;

/** Reports `disabled`, `ok` or `degraded` for readiness. Never fails readiness and caches results briefly. */
@Injectable()
export class MedplumHealthProbe implements IntegrationHealthProbe {
  readonly name = 'fhir';
  private cached?: { at: number; value: IntegrationHealth };

  constructor(private readonly gateway: MedplumGateway) {}

  async check(): Promise<IntegrationHealth> {
    if (!this.gateway.enabled) return 'disabled';
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) return this.cached.value;
    let value: IntegrationHealth;
    try {
      // An authenticated, minimal search proves both connectivity and credentials.
      await this.gateway.execute({ operation: 'health.check', resourceType: 'Organization' }, (c) =>
        c.search('Organization', { _count: '1', _elements: 'id' }),
      );
      value = 'ok';
    } catch {
      value = 'degraded';
    }
    this.cached = { at: Date.now(), value };
    return value;
  }
}
