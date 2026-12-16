import { MigrationInterface, QueryRunner } from 'typeorm';

/** Foundation schema: organizations (tenancy root) and a shared updated_at trigger function. */
export class Foundation1761800000000 implements MigrationInterface {
  name = 'Foundation1761800000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE organizations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(200) NOT NULL,
        slug varchar(64) NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED')),
        fhir_organization_id varchar(64),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_organizations_slug UNIQUE (slug)
      )`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE organizations`);
  }
}
