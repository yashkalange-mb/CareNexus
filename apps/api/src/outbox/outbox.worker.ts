import { Injectable, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AppConfigService } from '../config/app-config.service';
import { OutboxService } from './outbox.service';

/** Polls the outbox in-process. Safe to run on several instances (rows are claimed with SKIP LOCKED). */
@Injectable()
export class OutboxWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly outbox: OutboxService,
    private readonly config: AppConfigService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext('OutboxWorker');
  }

  onApplicationBootstrap(): void {
    if (!this.config.get('OUTBOX_WORKER_ENABLED')) return;
    this.timer = setInterval(() => void this.tick(), this.config.get('OUTBOX_POLL_INTERVAL_MS'));
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while ((await this.outbox.processDue()) > 0) {
        /* drain */
      }
    } catch (e) {
      this.logger.error({ errorClass: (e as Error).constructor.name }, 'Outbox poll failed');
    } finally {
      this.running = false;
    }
  }
}
