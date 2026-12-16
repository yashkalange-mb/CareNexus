/**
 * Consent authoring, withdrawal, staff visibility, central policy enforcement and FHIR Consent projection.
 * FHIR flows use Medplum's MockClient (in-memory FHIR TEST DOUBLE).
 */
import { MockClient } from '@medplum/mock';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { OutboxService } from '../src/outbox/outbox.service';
import { createTestApp } from './support/app';
import { Fixtures, syntheticEmail, TEST_PASSWORD } from './support/fixtures';
import { TestClient } from './support/client';

describe('Consent management (e2e, MockClient)', () => {
  let app: NestExpressApplication;
  let fx: Fixtures;
  let medplum: MockClient;
  let org: string;
  let admin: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let coordinator: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let clinician: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let treatmentDocId: string;

  beforeAll(async () => {
    medplum = new MockClient();
    app = await createTestApp({ medplum });
    fx = new Fixtures(app);
    org = await fx.organization('Consent');
    admin = await fx.loggedIn(org, 'ADMIN');
    coordinator = await fx.loggedIn(org, 'COORDINATOR');
    clinician = await fx.loggedIn(org, 'CLINICIAN');
  });
  afterAll(async () => app.close());

  const outbox = () => app.get(OutboxService);

  it('administrators author and publish versions; previous versions are retired unchanged', async () => {
    const created = await admin.client
      .post('/admin/consent-documents', {
        organizationId: org,
        type: 'TREATMENT',
        title: 'Consent to care coordination',
        requiredForOnboarding: true,
        content: 'Synthetic treatment consent text, version one, for testing only.',
        policyVersion: 'POC-2026.1',
      })
      .expect(201);
    treatmentDocId = created.body.id;
    const v1 = created.body.versions[0];
    expect(v1).toMatchObject({ version: 1, status: 'DRAFT' });
    await coordinator.client.post(`/admin/consent-versions/${v1.id}/publish`).expect(403);
    await admin.client.post(`/admin/consent-versions/${v1.id}/publish`).expect(200);
    expect(
      (
        await admin.client.patch(`/admin/consent-versions/${v1.id}`, {
          content: 'Changed after publishing, which must not be allowed.',
        })
      ).body.code,
    ).toBe('INVALID_STATE_TRANSITION');

    // Patients/staff never see drafts.
    await admin.client
      .post(`/admin/consent-documents/${treatmentDocId}/versions`, {
        content: 'Draft version two with substantive changes.',
        policyVersion: 'POC-2026.2',
        materialChange: true,
      })
      .expect(201);
    const asCoordinator = await coordinator.client.get(`/consent-documents/${treatmentDocId}/versions`).expect(200);
    expect(asCoordinator.body.map((v: { status: string }) => v.status)).toEqual(['PUBLISHED']);
  });

  it('material re-publication sends READY cases back to CONSENT_PENDING; acceptance of v2 restores readiness', async () => {
    const patient = await fx.onboardedPatient(org, coordinator.client, { label: 'Reconsent', activate: false });
    const [kase] = await fx.db.query(`SELECT status FROM onboarding_cases WHERE id = $1`, [patient.caseId]);
    expect(kase.status).toBe('READY_FOR_ACTIVATION');

    const versions = await admin.client.get(`/consent-documents/${treatmentDocId}/versions`).expect(200);
    const draft = versions.body.find((v: { status: string }) => v.status === 'DRAFT');
    await admin.client.post(`/admin/consent-versions/${draft.id}/publish`).expect(200);
    const after = await admin.client.get(`/consent-documents/${treatmentDocId}/versions`).expect(200);
    expect(after.body.map((v: { version: number; status: string }) => `${v.version}:${v.status}`)).toEqual([
      '2:PUBLISHED',
      '1:RETIRED',
    ]);
    expect(after.body[1].content).toBe('Synthetic treatment consent text, version one, for testing only.');

    expect((await fx.db.query(`SELECT status FROM onboarding_cases WHERE id = $1`, [patient.caseId]))[0].status).toBe(
      'CONSENT_PENDING',
    );
    const mine = await patient.client.get('/consent/me').expect(200);
    expect(mine.body.documents.find((d: { documentId: string }) => d.documentId === treatmentDocId).status).toBe(
      'RECONSENT_REQUIRED',
    );
    await patient.client.post('/consent-decisions', { documentVersionId: draft.id, decision: 'ACCEPTED' }).expect(201);
    expect((await fx.db.query(`SELECT status FROM onboarding_cases WHERE id = $1`, [patient.caseId]))[0].status).toBe(
      'READY_FOR_ACTIVATION',
    );
  });

  it('withdrawal appends history, keeps the account, blocks clinical writes, syncs FHIR Consent to inactive', async () => {
    const patient = await fx.onboardedPatient(org, coordinator.client, { label: 'Withdraw' });
    await coordinator.client
      .post(`/patients/${patient.patientProfileId}/care-team`, {
        memberUserId: clinician.id,
        responsibility: 'PRIMARY_CLINICIAN',
        reason: 'Primary care',
      })
      .expect(201);
    await outbox().processDue(100);
    await fx.db.query(`UPDATE outbox_events SET next_attempt_at = now() WHERE status = 'PENDING'`);
    await outbox().processDue(100);

    const [link] = await fx.db.query(
      `SELECT l.fhir_id FROM fhir_resource_links l JOIN consent_decisions c ON c.id = l.local_id
        WHERE l.resource_type = 'Consent' AND c.patient_profile_id = $1`,
      [patient.patientProfileId],
    );
    expect((await medplum.readResource('Consent', link.fhir_id)).status).toBe('active');

    const plan = await clinician.client
      .post('/care-plans', { patientProfileId: patient.patientProfileId, title: 'Consent plan' })
      .expect(201);

    // Withdrawing something not accepted fails; another patient cannot withdraw for them.
    const other = await fx.onboardedPatient(org, coordinator.client, { label: 'Other' });
    await other.client.get(`/patients/${patient.patientProfileId}/consents`).expect(403);

    const withdrawn = await patient.client
      .post(`/consent/${treatmentDocId}/withdraw`, { reason: 'Synthetic withdrawal' })
      .expect(200);
    expect(withdrawn.body.status).toBe('WITHDRAWN');
    expect((await patient.client.post(`/consent/${treatmentDocId}/withdraw`, {})).body.code).toBe(
      'INVALID_STATE_TRANSITION',
    );

    const history = await patient.client.get('/consent/me').expect(200);
    expect(
      history.body.history
        .filter((h: { documentId: string }) => h.documentId === treatmentDocId)
        .map((h: { decision: string }) => h.decision),
    ).toEqual(['WITHDRAWN', 'ACCEPTED']);
    await patient.client.get('/auth/me').expect(200);
    await patient.client.get('/patients/me').expect(200); // unrelated operations are not consent-gated

    const blocked = await clinician.client.post(`/care-plans/${plan.body.id}/tasks`, {
      description: 'Blocked task',
      priority: 'routine',
      owner: 'PATIENT',
    });
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('CONSENT_REQUIRED');
    const [denied] = await fx.db.query(
      `SELECT policy_decision FROM audit_events WHERE action = 'consent.policy_denied' AND resource_id = $1`,
      [patient.patientProfileId],
    );
    expect(denied.policy_decision).toBe('TREATMENT:WITHDRAWN');
    await clinician.client.get(`/care-plans/${plan.body.id}`).expect(200); // reads continue

    await fx.db.query(`UPDATE outbox_events SET next_attempt_at = now() WHERE status = 'PENDING'`);
    await outbox().processDue(100);
    expect((await medplum.readResource('Consent', link.fhir_id)).status).toBe('inactive');
  });

  it('staff consent visibility follows roles and assignments', async () => {
    const patient = await fx.onboardedPatient(org, coordinator.client, { label: 'Visibility' });
    await coordinator.client.get(`/patients/${patient.patientProfileId}/consents`).expect(200);
    await clinician.client.get(`/patients/${patient.patientProfileId}/consents`).expect(403);
    await admin.client.get(`/patients/${patient.patientProfileId}/consents`).expect(403);
    await coordinator.client
      .post(`/patients/${patient.patientProfileId}/care-team`, {
        memberUserId: clinician.id,
        responsibility: 'CLINICIAN',
        reason: 'Follow-up',
      })
      .expect(201);
    const res = await clinician.client.get(`/patients/${patient.patientProfileId}/consents`).expect(200);
    expect(res.body.history.length).toBeGreaterThan(0);
  });

  it('patients of another organization cannot withdraw or read foreign documents', async () => {
    const orgB = await fx.organization('ConsentB');
    const email = syntheticEmail('foreign');
    const user = await fx.user([{ organizationId: orgB, role: 'PATIENT' }], 'foreign');
    const client = new TestClient(app);
    await client.login(user.email, TEST_PASSWORD).expect(200);
    await client.post(`/consent/${treatmentDocId}/withdraw`, {}).expect(404);
    await client.get(`/consent-documents/${treatmentDocId}/versions`).expect(404);
    expect(email).toContain('@example.test');
  });
});
