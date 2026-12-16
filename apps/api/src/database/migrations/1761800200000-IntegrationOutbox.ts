import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Remote-integration bookkeeping: transactional outbox, integration operation log (no payloads) and links between
 * local records and FHIR resources (references and versions only, never clinical content).
 */
export class IntegrationOutbox1761800200000 implements MigrationInterface {
  name = 'IntegrationOutbox1761800200000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE outbox_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        type varchar(64) NOT NULL,
        aggregate_type varchar(64) NOT NULL,
        aggregate_id uuid NOT NULL,
        organization_id uuid REFERENCES organizations(id),
        payload jsonb NOT NULL DEFAULT '{}'::jsonb,
        idempotency_key varchar(200) NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PROCESSING','SUCCEEDED','FAILED')),
        attempts integer NOT NULL DEFAULT 0,
        max_attempts integer NOT NULL DEFAULT 8,
        next_attempt_at timestamptz NOT NULL DEFAULT now(),
        locked_at timestamptz,
        last_error_class varchar(64),
        processed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_outbox_idempotency UNIQUE (idempotency_key)
      )`);
    await q.query(`CREATE INDEX ix_outbox_due ON outbox_events (next_attempt_at) WHERE status = 'PENDING'`);
    await q.query(`CREATE INDEX ix_outbox_org_status ON outbox_events (organization_id, status, created_at DESC)`);
    await q.query(`CREATE INDEX ix_outbox_aggregate ON outbox_events (aggregate_type, aggregate_id)`);

    await q.query(`
      CREATE TABLE integration_operations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        system varchar(16) NOT NULL CHECK (system IN ('medplum','email')),
        operation varchar(64) NOT NULL,
        resource_type varchar(64),
        resource_id varchar(128),
        organization_id uuid,
        outbox_event_id uuid REFERENCES outbox_events(id) ON DELETE SET NULL,
        outcome varchar(16) NOT NULL CHECK (outcome IN ('SUCCESS','FAILURE')),
        error_class varchar(64),
        http_status integer,
        duration_ms integer,
        correlation_id varchar(64),
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(
      `CREATE INDEX ix_integration_ops_org_time ON integration_operations (organization_id, created_at DESC)`,
    );
    await q.query(`CREATE INDEX ix_integration_ops_outcome_time ON integration_operations (outcome, created_at DESC)`);

    await q.query(`
      CREATE TABLE fhir_resource_links (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES organizations(id),
        local_type varchar(64) NOT NULL,
        local_id uuid NOT NULL,
        resource_type varchar(64) NOT NULL,
        fhir_id varchar(64),
        version_id varchar(64),
        sync_status varchar(16) NOT NULL DEFAULT 'PENDING' CHECK (sync_status IN ('PENDING','SYNCED','FAILED')),
        last_error_class varchar(64),
        last_synced_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_fhir_link_local UNIQUE (local_type, local_id, resource_type),
        CONSTRAINT uq_fhir_link_remote UNIQUE (resource_type, fhir_id)
      )`);
    await q.query(`CREATE INDEX ix_fhir_links_org_status ON fhir_resource_links (organization_id, sync_status)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE fhir_resource_links`);
    await q.query(`DROP TABLE integration_operations`);
    await q.query(`DROP TABLE outbox_events`);
  }
}
