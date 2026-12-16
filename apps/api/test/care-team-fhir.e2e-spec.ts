/** CareTeam projection against Medplum's MockClient (in-memory FHIR TEST DOUBLE). */
import { MockClient } from '@medplum/mock';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { OutboxService } from '../src/outbox/outbox.service';
import { createTestApp } from './support/app';
import { Fixtures } from './support/fixtures';

describe('FHIR CareTeam projection & FHIR-backed self-service (e2e, MockClient)', () => {
  let app: NestExpressApplication;
  let fx: Fixtures;
  let medplum: MockClient;

  beforeAll(async () => {
    medplum = new MockClient();
    app = await createTestApp({ medplum });
    fx = new Fixtures(app);
  });
  afterAll(async () => app.close());

  it('retries until the Patient exists, then publishes the CareTeam with Practitioner participants', async () => {
    const org = await fx.organization('CT');
    await fx.consentDocument(org, 'TREATMENT');
    const coordinator = await fx.loggedIn(org, 'COORDINATOR');
    const clinician = await fx.loggedIn(org, 'CLINICIAN', 'ctclin');
    const patient = await fx.onboardedPatient(org, coordinator.client, { label: 'Carl', activate: false });
    await coordinator.client
      .post(`/patients/${patient.patientProfileId}/care-team`, {
        memberUserId: clinician.id,
        responsibility: 'PRIMARY_CLINICIAN',
        reason: 'Primary',
      })
      .expect(201);

    const outbox = app.get(OutboxService);
    await outbox.processDue(100);
    const [waiting] = await fx.db.query(
      `SELECT status, last_error_class FROM outbox_events WHERE type = 'fhir.careteam.sync' AND aggregate_id = $1`,
      [patient.patientProfileId],
    );
    expect(waiting).toEqual({ status: 'PENDING', last_error_class: 'dependency_pending' });

    await coordinator.client.post(`/onboarding/${patient.caseId}/activate`).expect(200);
    await outbox.processDue(100); // creates the Patient
    await fx.db.query(`UPDATE outbox_events SET next_attempt_at = now() WHERE aggregate_id = $1`, [
      patient.patientProfileId,
    ]);
    await outbox.processDue(100); // CareTeam now succeeds

    const [link] = await fx.db.query(
      `SELECT fhir_id, sync_status FROM fhir_resource_links WHERE local_id = $1 AND resource_type = 'CareTeam'`,
      [patient.patientProfileId],
    );
    expect(link.sync_status).toBe('SYNCED');
    const careTeam = await medplum.readResource('CareTeam', link.fhir_id);
    expect(careTeam.status).toBe('active');
    expect(careTeam.participant).toHaveLength(1);
    const practitioner = await medplum.readReference(careTeam.participant![0].member as never);
    expect((practitioner as { identifier: Array<{ value: string }> }).identifier[0].value).toBe(clinician.id);

    // Self-service phone change goes to the FHIR Patient with optimistic concurrency.
    const updated = await patient.client.patch('/patients/me', { phone: '+15550100555' }).expect(200);
    expect(updated.body).toMatchObject({ demographicsSource: 'fhir', demographics: { phone: '+15550100555' } });
  });
});
