import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Local references to FHIR CarePlan / Goal / Task resources: identifiers, versions and a status projection used for
 * authorization and filtering. Clinical text (titles, descriptions, due dates) is NOT stored here.
 */
export class CarePlans1761800500000 implements MigrationInterface {
  name = 'CarePlans1761800500000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE care_plan_records (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES organizations(id),
        patient_profile_id uuid NOT NULL REFERENCES patient_profiles(id),
        fhir_id varchar(64),
        version_id varchar(64),
        status varchar(16) NOT NULL CHECK (status IN ('DRAFT','ACTIVE','ON_HOLD','COMPLETED','REVOKED')),
        created_by_user_id uuid NOT NULL REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_care_plan_fhir UNIQUE (fhir_id)
      )`);
    await q.query(`CREATE INDEX ix_care_plans_patient ON care_plan_records (patient_profile_id, updated_at DESC)`);
    await q.query(`CREATE INDEX ix_care_plans_org_status ON care_plan_records (organization_id, status)`);

    await q.query(`
      CREATE TABLE care_plan_items (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        care_plan_id uuid NOT NULL REFERENCES care_plan_records(id),
        kind varchar(8) NOT NULL CHECK (kind IN ('GOAL','TASK')),
        fhir_id varchar(64),
        version_id varchar(64),
        status varchar(16) NOT NULL,
        task_owner varchar(16) CHECK (task_owner IN ('PATIENT','CARE_TEAM')),
        created_by_user_id uuid NOT NULL REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_care_plan_item_fhir UNIQUE (kind, fhir_id),
        CONSTRAINT ck_task_owner CHECK ((kind = 'TASK') = (task_owner IS NOT NULL))
      )`);
    await q.query(`CREATE INDEX ix_care_plan_items_plan ON care_plan_items (care_plan_id, kind)`);
    await q.query(
      `CREATE INDEX ix_care_plan_items_open_tasks ON care_plan_items (care_plan_id) WHERE kind = 'TASK' AND status IN ('REQUESTED','IN_PROGRESS')`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE care_plan_items`);
    await q.query(`DROP TABLE care_plan_records`);
  }
}
