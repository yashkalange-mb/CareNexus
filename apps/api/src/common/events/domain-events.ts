import { Global, Injectable, Module } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

/** Events published inside the publisher's transaction; listeners receive the same EntityManager. */
export interface DomainEventMap {
  emailVerified: { userId: string };
  consentChanged: { patientProfileId: string };
  consentDocumentPublished: { organizationId: string; documentId: string };
}

type Listener<K extends keyof DomainEventMap> = (em: EntityManager, payload: DomainEventMap[K]) => Promise<void>;

/**
 * Minimal synchronous, in-transaction event hub. It lets lower-level modules (identity, consent) announce facts that
 * higher-level workflows (onboarding) react to, without creating module dependency cycles.
 */
@Injectable()
export class DomainEvents {
  private readonly listeners: { [K in keyof DomainEventMap]?: Array<Listener<K>> } = {};

  on<K extends keyof DomainEventMap>(event: K, listener: Listener<K>): void {
    (this.listeners[event] ??= [] as never[]).push(listener as never);
  }

  async emit<K extends keyof DomainEventMap>(event: K, em: EntityManager, payload: DomainEventMap[K]): Promise<void> {
    for (const listener of (this.listeners[event] ?? []) as Array<Listener<K>>) await listener(em, payload);
  }
}

@Global()
@Module({ providers: [DomainEvents], exports: [DomainEvents] })
export class DomainEventsModule {}
