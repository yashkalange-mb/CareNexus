import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PinoLogger } from 'nestjs-pino';
import { EMAIL_PROVIDER, EmailDeliveryError, EmailMessage, EmailProvider } from './providers/email-provider';

export interface DirectSendOutcome {
  status: 'SENT' | 'FAILED';
  providerMessageId?: string;
  errorClass?: string;
  retryable?: boolean;
}

export interface AttemptContext {
  notificationId?: string | null;
  organizationId?: string | null;
}

/**
 * Sends email through the configured provider. Used directly for messages that carry one-time secrets (OTP, reset
 * and invitation links): those cannot be queued for retry because the secret is never persisted, so on failure the
 * user simply requests a new message. Logs never include recipients or content.
 */
@Injectable()
export class EmailService {
  constructor(
    @Inject(EMAIL_PROVIDER) private readonly provider: EmailProvider,
    private readonly logger: PinoLogger,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {
    this.logger.setContext('EmailService');
  }

  /**
   * Sends and records the attempt (kind, outcome, error class — never the recipient or content). Provider acceptance
   * is recorded as SENT; it does not prove the recipient received the message.
   */
  async sendNow(message: EmailMessage, kind: string, ctx: AttemptContext = {}): Promise<DirectSendOutcome> {
    let outcome: DirectSendOutcome;
    try {
      const result = await this.provider.send(message);
      this.logger.info({ kind, provider: this.provider.name, outcome: 'accepted' }, 'Email handed to provider');
      outcome = { status: 'SENT', providerMessageId: result.providerMessageId };
    } catch (err) {
      const errorClass = err instanceof EmailDeliveryError ? err.classification : 'unknown';
      const retryable = err instanceof EmailDeliveryError ? err.retryable : false;
      this.logger.warn({ kind, provider: this.provider.name, outcome: 'failed', errorClass }, 'Email delivery failed');
      outcome = { status: 'FAILED', errorClass, retryable };
    }
    await this.recordAttempt(kind, outcome, ctx);
    return outcome;
  }

  private async recordAttempt(kind: string, outcome: DirectSendOutcome, ctx: AttemptContext): Promise<void> {
    try {
      await this.dataSource.query(
        `INSERT INTO notification_delivery_attempts (notification_id, organization_id, kind, status, error_class, provider_message_id)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          ctx.notificationId ?? null,
          ctx.organizationId ?? null,
          kind,
          outcome.status,
          outcome.errorClass ?? null,
          outcome.providerMessageId?.slice(0, 200) ?? null,
        ],
      );
    } catch (e) {
      this.logger.error({ errorClass: (e as Error).constructor.name }, 'Failed to record delivery attempt');
    }
  }
}
