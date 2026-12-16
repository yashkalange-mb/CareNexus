import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Care-team assignments: the authorization source of truth for clinician/coordinator relationships to patients.
 * Ending an assignment sets ended_at (history is kept); the FHIR CareTeam is a synchronised projection.
 */
export class CareTeam1761800400000 implements MigrationInterface {
  name = 'CareTeam1761800400000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE care_team_assignments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES organizations(id),
        patient_profile_id uuid NOT NULL REFERENCES patient_profiles(id),
        member_user_id uuid NOT NULL REFERENCES users(id),
        member_role varchar(16) NOT NULL CHECK (member_role IN ('CLINICIAN','COORDINATOR')),
        responsibility varchar(32) NOT NULL CHECK (responsibility IN ('PRIMARY_CLINICIAN','CLINICIAN','CARE_COORDINATOR')),
        started_at timestamptz NOT NULL DEFAULT now(),
        ended_at timestamptz,
        assigned_by_user_id uuid NOT NULL REFERENCES users(id),
        ended_by_user_id uuid REFERENCES users(id),
        assignment_reason varchar(500) NOT NULL,
        end_reason varchar(500),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(
      `CREATE UNIQUE INDEX uq_care_team_active ON care_team_assignments (patient_profile_id, member_user_id) WHERE ended_at IS NULL`,
    );
    await q.query(`CREATE INDEX ix_care_team_member ON care_team_assignments (member_user_id) WHERE ended_at IS NULL`);
    await q.query(`CREATE INDEX ix_care_team_patient ON care_team_assignments (patient_profile_id, started_at DESC)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE care_team_assignments`);
  }
}
