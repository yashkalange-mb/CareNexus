import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { notFound } from '../common/http/app-exception';
import type { Page } from '../common/validation/common.schemas';
import { AppConfigService } from '../config/app-config.service';
import { User } from '../identity/entities/user.entity';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity';
import { OutboxService } from '../outbox/outbox.service';
import { EmailService } from './email.service';
import { Notification } from './entities/notification.entity';
import { EmailTemplates } from './templates/email-templates';

export const NOTIFICATION_EMAIL = 'notification.email';

export interface NotifyInput {
  userId: string;
  organizationId: string | null;
  kind: string;
  title: string;
  message: string;
  link?: string;
  /** Request an email. `emailAllowed: false` (e.g. communications consent) records SKIPPED instead. */
  email?: boolean;
  emailAllowed?: boolean;
}

export interface NotificationView {
  id: string;
  kind: string;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

const view = (n: Notification): NotificationView => ({
  id: n.id,
  kind: n.kind,
  title: n.title,
  message: n.message,
  link: n.link,
  read: n.readAt !== null,
  createdAt: n.createdAt.toISOString(),
});

@Injectable()
export class NotificationsService implements OnModuleInit {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly outbox: OutboxService,
    private readonly email: EmailService,
    private readonly config: AppConfigService,
  ) {}

  onModuleInit(): void {
    this.outbox.registerHandler(NOTIFICATION_EMAIL, (e) => this.deliver(e));
  }

  /** Creates the notification inside the caller's transaction and queues its email (if requested and allowed). */
  async notify(em: EntityManager, input: NotifyInput): Promise<string> {
    const wantsEmail = input.email === true;
    const allowed = input.emailAllowed !== false;
    const saved = await em.getRepository(Notification).save(
      em.getRepository(Notification).create({
        userId: input.userId,
        organizationId: input.organizationId,
        kind: input.kind,
        title: input.title,
        message: input.message,
        link: input.link ?? null,
        emailRequested: wantsEmail,
        emailStatus: !wantsEmail ? 'NONE' : allowed ? 'QUEUED' : 'SKIPPED',
      }),
    );
    if (wantsEmail && allowed) {
      await this.outbox.enqueue(em, {
        type: NOTIFICATION_EMAIL,
        aggregateType: 'Notification',
        aggregateId: saved.id,
        organizationId: input.organizationId,
        idempotencyKey: `${NOTIFICATION_EMAIL}:${saved.id}`,
        maxAttempts: 5,
      });
    }
    return saved.id;
  }

  /** Outbox handler: sends once, records every attempt, classifies failures for retry. */
  private async deliver(event: OutboxEvent): Promise<void> {
    const repo = this.dataSource.getRepository(Notification);
    const n = await repo.findOne({ where: { id: event.aggregateId } });
    if (!n || n.emailStatus === 'SENT') return; // already delivered: never send twice
    const user = await this.dataSource.getRepository(User).findOne({ where: { id: n.userId } });
    if (!user || user.status === 'DISABLED') {
      await repo.update({ id: n.id }, { emailStatus: 'SKIPPED' });
      return;
    }
    const link = `${this.config.get('FRONTEND_URL')}${n.link ?? '/'}`;
    const outcome = await this.email.sendNow(
      { to: user.email, ...EmailTemplates.accountUpdate(n.message, link) },
      n.kind,
      {
        notificationId: n.id,
        organizationId: n.organizationId,
      },
    );
    if (outcome.status === 'SENT') {
      await repo.update({ id: n.id }, { emailStatus: 'SENT' });
      return;
    }
    const retryable = outcome.retryable === true && event.attempts < event.maxAttempts;
    await repo.update({ id: n.id }, { emailStatus: retryable ? 'QUEUED' : 'FAILED' });
    throw Object.assign(new Error('email delivery failed'), {
      retryable: outcome.retryable === true,
      errorClass: outcome.errorClass ?? 'unknown',
    });
  }

  async listMine(
    userId: string,
    page: number,
    pageSize: number,
    unreadOnly = false,
  ): Promise<Page<NotificationView> & { unread: number }> {
    const qb = this.dataSource
      .getRepository(Notification)
      .createQueryBuilder('n')
      .where('n.user_id = :userId', { userId });
    if (unreadOnly) qb.andWhere('n.read_at IS NULL');
    const [rows, total] = await qb
      .orderBy('n.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    const unread = await this.dataSource
      .getRepository(Notification)
      .createQueryBuilder('n')
      .where('n.user_id = :userId AND n.read_at IS NULL', { userId })
      .getCount();
    return { items: rows.map(view), total, page, pageSize, unread };
  }

  async getMine(userId: string, id: string): Promise<NotificationView> {
    const n = await this.dataSource.getRepository(Notification).findOne({ where: { id, userId } });
    if (!n) throw notFound('Notification');
    return view(n);
  }

  async markRead(userId: string, id: string): Promise<NotificationView> {
    const n = await this.dataSource.getRepository(Notification).findOne({ where: { id, userId } });
    if (!n) throw notFound('Notification');
    if (!n.readAt) await this.dataSource.getRepository(Notification).update({ id }, { readAt: new Date() });
    return { ...view(n), read: true };
  }

  async markAllRead(userId: string): Promise<void> {
    await this.dataSource.query(`UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL`, [
      userId,
    ]);
  }

  /** Admin view: delivery status only (no content, no recipient addresses). */
  async deliveryStatus(organizationId: string, page: number, pageSize: number) {
    const [{ total }] = await this.dataSource.query(
      `SELECT count(*)::int AS total FROM notification_delivery_attempts WHERE organization_id = $1`,
      [organizationId],
    );
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT id, notification_id, kind, channel, status, error_class, attempted_at FROM notification_delivery_attempts
        WHERE organization_id = $1 ORDER BY attempted_at DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
      [organizationId],
    );
    const summary: Array<{ kind: string; status: string; count: number }> = await this.dataSource.query(
      `SELECT kind, status, count(*)::int AS count FROM notification_delivery_attempts
        WHERE organization_id = $1 AND attempted_at > now() - interval '30 days' GROUP BY kind, status ORDER BY kind, status`,
      [organizationId],
    );
    return {
      summary,
      items: rows.map((r) => ({
        id: r.id as string,
        notificationId: (r.notification_id as string | null) ?? null,
        kind: r.kind as string,
        channel: r.channel as string,
        status: r.status as string,
        errorClass: (r.error_class as string | null) ?? null,
        attemptedAt: (r.attempted_at as Date).toISOString(),
      })),
      total,
      page,
      pageSize,
    };
  }
}
