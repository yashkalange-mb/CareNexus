import { MigrationInterface, QueryRunner } from 'typeorm';

/** Email invitations that grant a staff role (currently CLINICIAN) in an organization when accepted. */
export class StaffInvitations1761800700000 implements MigrationInterface {
  name = 'StaffInvitations1761800700000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE staff_invitations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES organizations(id),
        role varchar(16) NOT NULL CHECK (role IN ('CLINICIAN')),
        email varchar(254) NOT NULL CHECK (email = lower(email)),
        given_name varchar(120) NOT NULL,
        family_name varchar(120) NOT NULL,
        token_hash char(64) NOT NULL,
        expires_at timestamptz NOT NULL,
        accepted_at timestamptz,
        accepted_by_user_id uuid REFERENCES users(id),
        revoked_at timestamptz,
        superseded_at timestamptz,
        invited_by_user_id uuid NOT NULL REFERENCES users(id),
        delivery_status varchar(16) NOT NULL DEFAULT 'PENDING' CHECK (delivery_status IN ('PENDING','SENT','FAILED')),
        delivery_error_class varchar(64),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_staff_invitations_token UNIQUE (token_hash)
      )`);
    await q.query(`CREATE INDEX ix_staff_invitations_org_time ON staff_invitations (organization_id, created_at DESC)`);
    await q.query(`CREATE INDEX ix_staff_invitations_org_email ON staff_invitations (organization_id, email)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE staff_invitations`);
  }
}
