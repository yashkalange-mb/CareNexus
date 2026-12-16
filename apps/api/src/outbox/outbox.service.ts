import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { PinoLogger } from 'nestjs-pino';
import { DataSource, EntityManager } from 'typeorm';
import { OutboxEvent } from './entities/outbox-event.entity';
import { backoffMs, isClassifiedError, OutboxHandler } from './outbox.types';

export interface EnqueueInput {
  type: string;
  aggregateType: string;
  aggregateId: string;
  organizationId?: string | null;
  payload?: OutboxEvent['payload'];
  /** Deduplicates enqueues of the same logical operation. Defaults to `${type}:${aggregateId}`. */
  idempotencyKey?: string;
  maxAttempts?: number;
}

const STALE_LOCK_MINUTES = 5;
const BATCH_SIZE = 10;

@Injectable()
export class OutboxService {
  private readonly handlers = new Map<string, OutboxHandler>();

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext('OutboxService');
  }

  registerHandler(type: string, handler: OutboxHandler): void {
    if (this.handlers.has(type)) throw new Error(`Outbox handler already registered for ${type}`);
    this.handlers.set(type, handler);
  }

  /**
   * Records an operation inside the caller's transaction so it commits atomically with the local change it follows.
   * Re-enqueueing with the same idempotency key is a no-op unless the earlier event already finished, in which case
   * the event is re-armed (e.g. a patient record changed again after a successful sync).
   */
  async enqueue(em: EntityManager, input: EnqueueInput): Promise<void> {
    await em.query(
      `INSERT INTO outbox_events (type, aggregate_type, aggregate_id, organization_id, payload, idempotency_key, max_attempts)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (idempotency_key) DO UPDATE
         SET status = 'PENDING', attempts = 0, next_attempt_at = now(), last_error_class = NULL,
             payload = EXCLUDED.payload, updated_at = now()
       WHERE outbox_events.status IN ('SUCCEEDED', 'FAILED')`,
      [
        input.type,
        input.aggregateType,
        input.aggregateId,
        input.organizationId ?? null,
        JSON.stringify(input.payload ?? {}),
        input.idempotencyKey ?? `${input.type}:${input.aggregateId}`,
        input.maxAttempts ?? 8,
      ],
    );
  }

  /** Claims and processes one batch of due events. Returns the number processed. */
  async processDue(limit = BATCH_SIZE): Promise<number> {
    const [claimed]: [Array<Record<string, unknown>>, number] = await this.dataSource.query(
      `UPDATE outbox_events SET status = 'PROCESSING', locked_at = now(), attempts = attempts + 1, updated_at = now()
        WHERE id IN (
          SELECT id FROM outbox_events
           WHERE (status = 'PENDING' AND next_attempt_at <= now())
              OR (status = 'PROCESSING' AND locked_at < now() - ($2 || ' minutes')::interval)
           ORDER BY next_attempt_at
           FOR UPDATE SKIP LOCKED
           LIMIT $1)
        RETURNING id`,
      [limit, String(STALE_LOCK_MINUTES)],
    );
    for (const row of claimed) {
      const event = await this.dataSource.getRepository(OutboxEvent).findOneByOrFail({ id: row.id as string });
      await this.dispatch(event);
    }
    return claimed.length;
  }

  /** Administrator-requested retry of a FAILED event, scoped to the given organizations. */
  async retry(eventId: string, organizationIds: string[]): Promise<boolean> {
    const [, affected] = await this.dataSource.query(
      `UPDATE outbox_events SET status = 'PENDING', attempts = 0, next_attempt_at = now(), last_error_class = NULL, updated_at = now()
        WHERE id = $1 AND status = 'FAILED' AND organization_id = ANY($2)`,
      [eventId, organizationIds],
    );
    return affected === 1;
  }

  private async dispatch(event: OutboxEvent): Promise<void> {
    const handler = this.handlers.get(event.type);
    const repo = this.dataSource.getRepository(OutboxEvent);
    if (!handler) {
      await repo.update({ id: event.id }, { status: 'FAILED', lastErrorClass: 'no_handler', lockedAt: null });
      this.logger.error({ eventType: event.type, eventId: event.id }, 'No outbox handler registered');
      return;
    }
    try {
      await handler(event);
      await repo.update(
        { id: event.id },
        { status: 'SUCCEEDED', processedAt: new Date(), lockedAt: null, lastErrorClass: null },
      );
    } catch (err) {
      const retryable = isClassifiedError(err) ? err.retryable : false;
      const errorClass = isClassifiedError(err) ? err.errorClass : 'handler_error';
      const exhausted = event.attempts >= event.maxAttempts;
      if (retryable && !exhausted) {
        await repo.update(
          { id: event.id },
          {
            status: 'PENDING',
            lockedAt: null,
            lastErrorClass: errorClass,
            nextAttemptAt: new Date(Date.now() + backoffMs(event.attempts)),
          },
        );
      } else {
        await repo.update(
          { id: event.id },
          {
            status: 'FAILED',
            lockedAt: null,
            lastErrorClass: exhausted && retryable ? `${errorClass}:exhausted` : errorClass,
          },
        );
      }
      this.logger.warn(
        { eventType: event.type, eventId: event.id, attempt: event.attempts, errorClass, retryable, exhausted },
        'Outbox delivery failed',
      );
    }
  }
}
