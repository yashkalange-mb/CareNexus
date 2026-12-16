import { Inject, Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ClientStorage, MedplumClient, MemoryStorage } from '@medplum/core';
import { PinoLogger } from 'nestjs-pino';
import { Repository } from 'typeorm';
import { RequestContext } from '../common/context/request-context';
import { AppConfigService } from '../config/app-config.service';
import { IntegrationOperation } from './entities/integration-operation.entity';
import { FhirIntegrationError, IntegrationDisabledError, translateMedplumError } from './fhir-errors';

/** Allows tests to inject a Medplum test double (e.g. `MockClient`). Never bound in production code. */
export const MEDPLUM_CLIENT_OVERRIDE = Symbol('MEDPLUM_CLIENT_OVERRIDE');

export interface OperationContext {
  operation: string;
  resourceType?: string;
  resourceId?: string;
  organizationId?: string;
  outboxEventId?: string;
}

/**
 * The only component that talks to Medplum. Owns authentication (OAuth2 client credentials, server-side only),
 * request timeouts, error translation and the integration-operation log. SDK auto-retries are disabled so that
 * CareNexus decides what is safe to retry.
 */
@Injectable()
export class MedplumGateway {
  private client?: MedplumClient;

  constructor(
    private readonly config: AppConfigService,
    @InjectRepository(IntegrationOperation) private readonly operations: Repository<IntegrationOperation>,
    private readonly logger: PinoLogger,
    @Optional() @Inject(MEDPLUM_CLIENT_OVERRIDE) private readonly override?: MedplumClient,
  ) {
    this.logger.setContext('MedplumGateway');
  }

  get enabled(): boolean {
    return Boolean(this.override) || this.config.get('MEDPLUM_MODE') === 'enabled';
  }

  private getClient(): MedplumClient {
    if (this.override) return this.override;
    if (!this.enabled) throw new IntegrationDisabledError();
    if (!this.client) {
      const timeoutMs = this.config.get('MEDPLUM_TIMEOUT_MS');
      this.client = new MedplumClient({
        baseUrl: this.config.get('MEDPLUM_BASE_URL'),
        clientId: this.config.get('MEDPLUM_CLIENT_ID'),
        clientSecret: this.config.get('MEDPLUM_CLIENT_SECRET'),
        storage: new ClientStorage(new MemoryStorage()),
        maxRetries: 0,
        cacheTime: 0,
        autoBatchTime: 0,
        fetch: (url: string, init?: RequestInit) => {
          const timeout = AbortSignal.timeout(timeoutMs);
          const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
          return fetch(url, { ...init, signal });
        },
      });
    }
    return this.client;
  }

  /** Runs a Medplum call: translates failures, records an operation row (no payloads) and logs class/duration only. */
  async execute<T>(ctx: OperationContext, fn: (client: MedplumClient) => Promise<T>): Promise<T> {
    const client = this.getClient();
    const started = Date.now();
    try {
      const result = await fn(client);
      const resourceId = ctx.resourceId ?? (result as { id?: string } | undefined)?.id;
      await this.record(ctx, 'SUCCESS', started, undefined, resourceId);
      return result;
    } catch (err) {
      const translated = translateMedplumError(err);
      await this.record(ctx, 'FAILURE', started, translated);
      this.logger.warn(
        {
          operation: ctx.operation,
          errorClass: translated.errorClass,
          remoteStatus: translated.remoteStatus,
          durationMs: Date.now() - started,
        },
        'Medplum operation failed',
      );
      throw translated;
    }
  }

  private async record(
    ctx: OperationContext,
    outcome: 'SUCCESS' | 'FAILURE',
    started: number,
    error?: FhirIntegrationError,
    resourceId?: string,
  ) {
    try {
      await this.operations.insert({
        system: 'medplum',
        operation: ctx.operation,
        resourceType: ctx.resourceType ?? null,
        resourceId: resourceId ?? ctx.resourceId ?? null,
        organizationId: ctx.organizationId ?? null,
        outboxEventId: ctx.outboxEventId ?? null,
        outcome,
        errorClass: error?.errorClass ?? null,
        httpStatus: error?.remoteStatus ?? null,
        durationMs: Date.now() - started,
        correlationId: RequestContext.correlationId ?? null,
      });
    } catch (e) {
      this.logger.error({ errorClass: (e as Error).constructor.name }, 'Failed to record integration operation');
    }
  }
}
