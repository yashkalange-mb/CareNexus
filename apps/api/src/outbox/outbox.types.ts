import type { OutboxEvent } from './entities/outbox-event.entity';

/** Thrown (or mapped) by handlers to tell the worker whether a retry can help. */
export interface ClassifiedError {
  retryable: boolean;
  errorClass: string;
}

export const isClassifiedError = (e: unknown): e is ClassifiedError =>
  typeof e === 'object' && e !== null && 'retryable' in e && 'errorClass' in e;

/** Handlers must be idempotent: delivery is at-least-once. */
export type OutboxHandler = (event: OutboxEvent) => Promise<void>;

/** Exponential backoff with jitter: 5 s, 10 s, 20 s … capped at 15 minutes. */
export function backoffMs(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(15 * 60_000, 5_000 * 2 ** Math.max(0, attempt - 1));
  return Math.round(base * (0.8 + random() * 0.4));
}
