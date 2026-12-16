import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { PinoLogger } from 'nestjs-pino';
import { EntityManager, Repository } from 'typeorm';
import { RequestContext } from '../common/context/request-context';
import { AuditEvent, AuditOutcome } from './entities/audit-event.entity';

export interface AuditInput {
  action: string;
  outcome: AuditOutcome;
  actorUserId?: string | null;
  organizationId?: string | null;
  resourceType?: string;
  resourceId?: string;
  policyDecision?: string;
  /** Non-identifying context only (ids, codes, counts, state names). */
  metadata?: Record<string, string | number | boolean | null>;
}

/** Keys that must never appear in audit metadata because they would carry PHI or secrets. */
const FORBIDDEN_METADATA_KEY = /name|email|phone|birth|address|password|otp|code|token|secret|note|description/i;

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditEvent) private readonly repo: Repository<AuditEvent>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext('AuditService');
  }

  /**
   * Records an audit event. Pass `manager` to write inside the caller's transaction so the event commits (or rolls
   * back) together with the change it describes.
   */
  async record(input: AuditInput, manager?: EntityManager): Promise<void> {
    const metadata = input.metadata ?? {};
    const badKey = Object.keys(metadata).find((k) => FORBIDDEN_METADATA_KEY.test(k));
    if (badKey) throw new Error(`Audit metadata key "${badKey}" is not permitted`);

    const repo = manager ? manager.getRepository(AuditEvent) : this.repo;
    await repo.insert({
      action: input.action,
      outcome: input.outcome,
      actorUserId: input.actorUserId ?? null,
      organizationId: input.organizationId ?? null,
      resourceType: input.resourceType ?? null,
      resourceId: input.resourceId ?? null,
      policyDecision: input.policyDecision ?? null,
      correlationId: RequestContext.correlationId ?? null,
      metadata,
    });
  }

  /** Audit writes for denials/failures must not mask the original error; failures are logged and swallowed. */
  async recordSafely(input: AuditInput): Promise<void> {
    try {
      await this.record(input);
    } catch (e) {
      this.logger.error({ errorClass: (e as Error).constructor.name, action: input.action }, 'Audit write failed');
    }
  }
}
