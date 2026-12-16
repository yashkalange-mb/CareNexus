/**
 * Runs the activation → FHIR Patient flow against Medplum's MockClient (in-memory FHIR TEST DOUBLE). Proves CareNexus'
 * wiring (outbox, mapping, draft purge); it does not prove behaviour of a real Medplum server.
 */
import { MockClient } from '@medplum/mock';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { OutboxService } from '../src/outbox/outbox.service';
import { createTestApp } from './support/app';
import { Fixtures } from './support/fixtures';

describe('FHIR Patient synchronisation on activation (e2e, MockClient)', () => {
  let app: NestExpressApplication;
  let fx: Fixtures;
  let medplum: MockClient;

  beforeAll(async () => {
    medplum = new MockClient();
    app = await createTestApp({ medplum });
    fx = new Fixtures(app);
  });
  afterAll(async () => app.close());

  it('creates the FHIR Patient once, stores the reference and clears local demographics', async () => {
    const org = await fx.organization('Sync');
    await fx.consentDocument(org, 'TREATMENT');
    const coordinator = await fx.loggedIn(org, 'COORDINATOR');
    const patient = await fx.onboardedPatient(org, coordinator.client, { label: 'Fhirsync' });

    const readiness = await coordinator.client.get('/health/readiness').expect(200);
    expect(readiness.body.checks.fhir).toBe('ok');

    await app.get(OutboxService).processDue(100);
    const [link] = await fx.db.query(
      `SELECT fhir_id, version_id, sync_status FROM fhir_resource_links WHERE local_type = 'PatientProfile' AND local_id = $1`,
      [patient.patientProfileId],
    );
    expect(link.sync_status).toBe('SYNCED');
    const resource = await medplum.readResource('Patient', link.fhir_id);
    expect(resource.name?.[0]).toMatchObject({ family: 'Fhirsync', given: ['Synthetic'] });
    expect(resource.birthDate).toBe('1985-04-12');
    expect(resource.identifier?.[0]?.value).toBe(patient.patientProfileId);

    const [kase] = await fx.db.query(`SELECT draft FROM onboarding_cases WHERE id = $1`, [patient.caseId]);
    expect(kase.draft).toBeNull();

    // Re-running delivery is a no-op (idempotent handler).
    await fx.db.query(`UPDATE outbox_events SET status = 'PENDING', next_attempt_at = now() WHERE aggregate_id = $1`, [
      patient.patientProfileId,
    ]);
    await app.get(OutboxService).processDue(100);
    const [again] = await fx.db.query(`SELECT fhir_id FROM fhir_resource_links WHERE local_id = $1`, [
      patient.patientProfileId,
    ]);
    expect(again.fhir_id).toBe(link.fhir_id);

    const ops = await fx.db.query(
      `SELECT operation, outcome FROM integration_operations WHERE organization_id = $1 ORDER BY created_at`,
      [org],
    );
    expect(ops).toEqual(expect.arrayContaining([{ operation: 'Patient.create', outcome: 'SUCCESS' }]));
  });
});
