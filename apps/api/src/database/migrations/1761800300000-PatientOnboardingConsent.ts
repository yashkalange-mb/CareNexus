import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Patient application records, invitations, the onboarding workflow, and consent documents/decisions.
 * Demographics live in onboarding_cases.draft only until the FHIR Patient exists (see design).
 */
export class PatientOnboardingConsent1761800300000 implements MigrationInterface {
  name = 'PatientOnboardingConsent1761800300000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE patient_profiles (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES organizations(id),
        user_id uuid REFERENCES users(id),
        status varchar(16) NOT NULL DEFAULT 'ONBOARDING' CHECK (status IN ('ONBOARDING','ACTIVE','INACTIVE')),
        display_name varchar(240) NOT NULL,
        contact_email varchar(254) NOT NULL CHECK (contact_email = lower(contact_email)),
        communication_preference varchar(16) CHECK (communication_preference IN ('EMAIL','PHONE','SMS')),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(
      `CREATE UNIQUE INDEX uq_patient_profiles_org_user ON patient_profiles (organization_id, user_id) WHERE user_id IS NOT NULL`,
    );
    await q.query(`CREATE INDEX ix_patient_profiles_org_status ON patient_profiles (organization_id, status)`);
    await q.query(
      `CREATE INDEX ix_patient_profiles_org_name ON patient_profiles (organization_id, lower(display_name))`,
    );

    await q.query(`
      CREATE TABLE patient_invitations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES organizations(id),
        patient_profile_id uuid NOT NULL REFERENCES patient_profiles(id),
        email varchar(254) NOT NULL CHECK (email = lower(email)),
        token_hash char(64) NOT NULL,
        expires_at timestamptz NOT NULL,
        accepted_at timestamptz,
        revoked_at timestamptz,
        superseded_at timestamptz,
        invited_by_user_id uuid NOT NULL REFERENCES users(id),
        delivery_status varchar(16) NOT NULL DEFAULT 'PENDING' CHECK (delivery_status IN ('PENDING','SENT','FAILED')),
        delivery_error_class varchar(64),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_patient_invitations_token UNIQUE (token_hash)
      )`);
    await q.query(`CREATE INDEX ix_invitations_org_time ON patient_invitations (organization_id, created_at DESC)`);
    await q.query(`CREATE INDEX ix_invitations_profile ON patient_invitations (patient_profile_id)`);

    await q.query(`
      CREATE TABLE onboarding_cases (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES organizations(id),
        patient_profile_id uuid NOT NULL REFERENCES patient_profiles(id),
        status varchar(32) NOT NULL CHECK (status IN ('INVITED','EMAIL_PENDING','EMAIL_VERIFIED','INFORMATION_PENDING',
          'IDENTITY_REVIEW_PENDING','CONSENT_PENDING','READY_FOR_ACTIVATION','ACTIVE','REJECTED','CANCELLED')),
        draft jsonb,
        corrections_requested_reason varchar(1000),
        submitted_at timestamptz,
        activated_at timestamptz,
        activated_by_user_id uuid REFERENCES users(id),
        closed_reason varchar(1000),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_onboarding_case_profile UNIQUE (patient_profile_id)
      )`);
    await q.query(
      `CREATE INDEX ix_onboarding_org_status ON onboarding_cases (organization_id, status, updated_at DESC)`,
    );

    await q.query(`
      CREATE TABLE onboarding_transitions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id uuid NOT NULL REFERENCES onboarding_cases(id),
        from_status varchar(32),
        to_status varchar(32) NOT NULL,
        actor_user_id uuid REFERENCES users(id),
        actor_kind varchar(16) NOT NULL CHECK (actor_kind IN ('PATIENT','STAFF','SYSTEM')),
        reason varchar(1000),
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX ix_onboarding_transitions_case ON onboarding_transitions (case_id, created_at)`);

    await q.query(`
      CREATE TABLE identity_reviews (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id uuid NOT NULL REFERENCES onboarding_cases(id),
        reviewer_user_id uuid NOT NULL REFERENCES users(id),
        decision varchar(32) NOT NULL CHECK (decision IN ('APPROVED','REJECTED','CORRECTIONS_REQUESTED')),
        reason varchar(1000),
        method varchar(64) NOT NULL DEFAULT 'STAFF_REVIEW',
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX ix_identity_reviews_case ON identity_reviews (case_id, created_at DESC)`);

    await q.query(`
      CREATE TABLE consent_documents (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES organizations(id),
        type varchar(32) NOT NULL CHECK (type IN ('TREATMENT','PRIVACY_NOTICE','DATA_SHARING','COMMUNICATIONS')),
        title varchar(200) NOT NULL,
        required_for_onboarding boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_consent_documents_org_type UNIQUE (organization_id, type)
      )`);

    await q.query(`
      CREATE TABLE consent_document_versions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        document_id uuid NOT NULL REFERENCES consent_documents(id),
        version integer NOT NULL CHECK (version > 0),
        status varchar(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','RETIRED')),
        content text NOT NULL,
        content_hash char(64) NOT NULL,
        policy_version varchar(32) NOT NULL,
        material_change boolean NOT NULL DEFAULT true,
        published_at timestamptz,
        published_by_user_id uuid REFERENCES users(id),
        created_by_user_id uuid REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_consent_version UNIQUE (document_id, version)
      )`);
    await q.query(
      `CREATE UNIQUE INDEX uq_consent_one_published ON consent_document_versions (document_id) WHERE status = 'PUBLISHED'`,
    );
    await q.query(`
      CREATE FUNCTION consent_version_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP = 'DELETE' AND OLD.status <> 'DRAFT' THEN
          RAISE EXCEPTION 'published consent document versions cannot be deleted';
        END IF;
        IF TG_OP = 'UPDATE' AND OLD.status <> 'DRAFT' AND (
             NEW.content IS DISTINCT FROM OLD.content OR NEW.content_hash IS DISTINCT FROM OLD.content_hash OR
             NEW.version IS DISTINCT FROM OLD.version OR NEW.policy_version IS DISTINCT FROM OLD.policy_version OR
             NEW.document_id IS DISTINCT FROM OLD.document_id OR NEW.published_at IS DISTINCT FROM OLD.published_at OR
             (OLD.status = 'RETIRED' AND NEW.status <> 'RETIRED')) THEN
          RAISE EXCEPTION 'published consent document versions are immutable';
        END IF;
        RETURN COALESCE(NEW, OLD);
      END $$`);
    await q.query(`CREATE TRIGGER tr_consent_version_immutable BEFORE UPDATE OR DELETE ON consent_document_versions
      FOR EACH ROW EXECUTE FUNCTION consent_version_immutable()`);

    await q.query(`
      CREATE TABLE consent_decisions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES organizations(id),
        patient_profile_id uuid NOT NULL REFERENCES patient_profiles(id),
        document_id uuid NOT NULL REFERENCES consent_documents(id),
        document_version_id uuid NOT NULL REFERENCES consent_document_versions(id),
        decision varchar(16) NOT NULL CHECK (decision IN ('ACCEPTED','DECLINED','WITHDRAWN')),
        decided_at timestamptz NOT NULL DEFAULT now(),
        actor_user_id uuid NOT NULL REFERENCES users(id),
        capture_method varchar(32) NOT NULL CHECK (capture_method IN ('PORTAL_SELF_SERVICE')),
        policy_version varchar(32) NOT NULL,
        supersedes_decision_id uuid REFERENCES consent_decisions(id),
        withdrawal_reason varchar(1000),
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(
      `CREATE INDEX ix_consent_decisions_patient ON consent_decisions (patient_profile_id, document_id, decided_at DESC)`,
    );
    await q.query(`CREATE INDEX ix_consent_decisions_org ON consent_decisions (organization_id, decided_at DESC)`);
    await q.query(`
      CREATE FUNCTION consent_decisions_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'consent_decisions is append-only';
      END $$`);
    await q.query(`CREATE TRIGGER tr_consent_decisions_append_only BEFORE UPDATE OR DELETE ON consent_decisions
      FOR EACH ROW EXECUTE FUNCTION consent_decisions_append_only()`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE consent_decisions`);
    await q.query(`DROP FUNCTION consent_decisions_append_only()`);
    await q.query(`DROP TABLE consent_document_versions`);
    await q.query(`DROP FUNCTION consent_version_immutable()`);
    await q.query(`DROP TABLE consent_documents`);
    await q.query(`DROP TABLE identity_reviews`);
    await q.query(`DROP TABLE onboarding_transitions`);
    await q.query(`DROP TABLE onboarding_cases`);
    await q.query(`DROP TABLE patient_invitations`);
    await q.query(`DROP TABLE patient_profiles`);
  }
}
