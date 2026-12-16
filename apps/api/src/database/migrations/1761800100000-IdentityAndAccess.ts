import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Accounts, organization memberships, server-side sessions, one-time verification secrets and the append-only audit
 * log. Emails are stored normalised (lower-case) and unique; secrets are stored only as keyed hashes.
 */
export class IdentityAndAccess1761800100000 implements MigrationInterface {
  name = 'IdentityAndAccess1761800100000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email varchar(254) NOT NULL,
        full_name varchar(120) NOT NULL,
        password_hash text NOT NULL,
        status varchar(32) NOT NULL DEFAULT 'PENDING_VERIFICATION'
          CHECK (status IN ('PENDING_VERIFICATION','ACTIVE','DISABLED')),
        email_verified_at timestamptz,
        session_version integer NOT NULL DEFAULT 1,
        failed_login_count integer NOT NULL DEFAULT 0,
        locked_until timestamptz,
        last_login_at timestamptz,
        password_changed_at timestamptz,
        terms_version varchar(32),
        terms_accepted_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_users_email UNIQUE (email),
        CONSTRAINT ck_users_email_normalized CHECK (email = lower(btrim(email)))
      )`);
    await q.query(`CREATE INDEX ix_users_status ON users (status)`);

    await q.query(`
      CREATE TABLE organization_memberships (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
        role varchar(16) NOT NULL CHECK (role IN ('PATIENT','CLINICIAN','COORDINATOR','ADMIN')),
        status varchar(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','REVOKED')),
        granted_by_user_id uuid REFERENCES users(id),
        revoked_by_user_id uuid REFERENCES users(id),
        revoked_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE UNIQUE INDEX uq_memberships_active ON organization_memberships (user_id, organization_id, role)
      WHERE status = 'ACTIVE'`);
    await q.query(`CREATE INDEX ix_memberships_org_role ON organization_memberships (organization_id, role, status)`);
    await q.query(`CREATE INDEX ix_memberships_user ON organization_memberships (user_id, status)`);

    // Schema expected by connect-pg-simple.
    await q.query(`
      CREATE TABLE user_sessions (
        sid varchar NOT NULL PRIMARY KEY,
        sess json NOT NULL,
        expire timestamp(6) NOT NULL
      )`);
    await q.query(`CREATE INDEX ix_user_sessions_expire ON user_sessions (expire)`);

    await q.query(`
      CREATE TABLE email_verification_challenges (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        purpose varchar(32) NOT NULL CHECK (purpose IN ('EMAIL_VERIFICATION')),
        code_hash char(64) NOT NULL,
        expires_at timestamptz NOT NULL,
        attempts integer NOT NULL DEFAULT 0,
        max_attempts integer NOT NULL DEFAULT 5,
        consumed_at timestamptz,
        superseded_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(
      `CREATE INDEX ix_verification_user_purpose ON email_verification_challenges (user_id, purpose, created_at DESC)`,
    );

    await q.query(`
      CREATE TABLE password_reset_tokens (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash char(64) NOT NULL,
        expires_at timestamptz NOT NULL,
        used_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_password_reset_token_hash UNIQUE (token_hash)
      )`);
    await q.query(`CREATE INDEX ix_password_reset_user ON password_reset_tokens (user_id, created_at DESC)`);

    // Audit log: no foreign keys (history must survive account lifecycle changes); append-only via trigger.
    await q.query(`
      CREATE TABLE audit_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        occurred_at timestamptz NOT NULL DEFAULT now(),
        actor_user_id uuid,
        organization_id uuid,
        action varchar(64) NOT NULL,
        resource_type varchar(64),
        resource_id varchar(128),
        outcome varchar(16) NOT NULL CHECK (outcome IN ('SUCCESS','FAILURE','DENIED')),
        correlation_id varchar(64),
        policy_decision varchar(128),
        metadata jsonb NOT NULL DEFAULT '{}'::jsonb
      )`);
    await q.query(`CREATE INDEX ix_audit_org_time ON audit_events (organization_id, occurred_at DESC)`);
    await q.query(`CREATE INDEX ix_audit_action_time ON audit_events (action, occurred_at DESC)`);
    await q.query(`CREATE INDEX ix_audit_actor_time ON audit_events (actor_user_id, occurred_at DESC)`);
    await q.query(`
      CREATE FUNCTION audit_events_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'audit_events is append-only';
      END $$`);
    await q.query(`CREATE TRIGGER tr_audit_events_no_update BEFORE UPDATE OR DELETE ON audit_events
      FOR EACH ROW EXECUTE FUNCTION audit_events_append_only()`);
    await q.query(`CREATE TRIGGER tr_audit_events_no_truncate BEFORE TRUNCATE ON audit_events
      FOR EACH STATEMENT EXECUTE FUNCTION audit_events_append_only()`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE audit_events`);
    await q.query(`DROP FUNCTION audit_events_append_only()`);
    await q.query(`DROP TABLE password_reset_tokens`);
    await q.query(`DROP TABLE email_verification_challenges`);
    await q.query(`DROP TABLE user_sessions`);
    await q.query(`DROP TABLE organization_memberships`);
    await q.query(`DROP TABLE users`);
  }
}
