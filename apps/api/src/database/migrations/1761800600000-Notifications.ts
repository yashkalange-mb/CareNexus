import { MigrationInterface, QueryRunner } from 'typeorm';

/** In-app notifications and email delivery attempts. Attempts never store recipients' addresses or message content. */
export class Notifications1761800600000 implements MigrationInterface {
  name = 'Notifications1761800600000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE notifications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id),
        organization_id uuid REFERENCES organizations(id),
        kind varchar(48) NOT NULL,
        title varchar(160) NOT NULL,
        message varchar(500) NOT NULL,
        link varchar(300),
        read_at timestamptz,
        email_requested boolean NOT NULL DEFAULT false,
        email_status varchar(16) NOT NULL DEFAULT 'NONE' CHECK (email_status IN ('NONE','QUEUED','SENT','FAILED','SKIPPED')),
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX ix_notifications_user_time ON notifications (user_id, created_at DESC)`);
    await q.query(`CREATE INDEX ix_notifications_user_unread ON notifications (user_id) WHERE read_at IS NULL`);
    await q.query(`CREATE INDEX ix_notifications_org_time ON notifications (organization_id, created_at DESC)`);

    await q.query(`
      CREATE TABLE notification_delivery_attempts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        notification_id uuid REFERENCES notifications(id),
        organization_id uuid REFERENCES organizations(id),
        kind varchar(48) NOT NULL,
        channel varchar(16) NOT NULL DEFAULT 'EMAIL' CHECK (channel IN ('EMAIL')),
        status varchar(16) NOT NULL CHECK (status IN ('SENT','FAILED')),
        error_class varchar(64),
        provider_message_id varchar(200),
        attempted_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(
      `CREATE INDEX ix_delivery_attempts_org_time ON notification_delivery_attempts (organization_id, attempted_at DESC)`,
    );
    await q.query(`CREATE INDEX ix_delivery_attempts_notification ON notification_delivery_attempts (notification_id)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE notification_delivery_attempts`);
    await q.query(`DROP TABLE notifications`);
  }
}
