/**
 * Care plans, goals and tasks. FHIR-enabled flows run against Medplum's MockClient (in-memory FHIR TEST DOUBLE);
 * a second app instance verifies integration-disabled behaviour.
 */
import { MockClient } from '@medplum/mock';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { OutboxService } from '../src/outbox/outbox.service';
import { createTestApp } from './support/app';
import { Fixtures } from './support/fixtures';

describe('Care plans, goals and tasks (e2e, MockClient)', () => {
  let app: NestExpressApplication;
  let fx: Fixtures;
  let medplum: MockClient;
  let org: string;
  let coordinator: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let clinician: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let unassigned: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let admin: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let patientA: Awaited<ReturnType<Fixtures['onboardedPatient']>>;
  let patientB: Awaited<ReturnType<Fixtures['onboardedPatient']>>;

  beforeAll(async () => {
    medplum = new MockClient();
    app = await createTestApp({ medplum });
    fx = new Fixtures(app);
    org = await fx.organization('Plans');
    await fx.consentDocument(org, 'TREATMENT');
    coordinator = await fx.loggedIn(org, 'COORDINATOR');
    clinician = await fx.loggedIn(org, 'CLINICIAN', 'planclin');
    unassigned = await fx.loggedIn(org, 'CLINICIAN', 'unassigned');
    admin = await fx.loggedIn(org, 'ADMIN');
    patientA = await fx.onboardedPatient(org, coordinator.client, { label: 'Ava' });
    patientB = await fx.onboardedPatient(org, coordinator.client, { label: 'Ben' });
    for (const p of [patientA, patientB]) {
      await coordinator.client
        .post(`/patients/${p.patientProfileId}/care-team`, {
          memberUserId: clinician.id,
          responsibility: 'PRIMARY_CLINICIAN',
          reason: 'Primary',
        })
        .expect(201);
    }
    await app.get(OutboxService).processDue(100); // create FHIR Patients
  });
  afterAll(async () => app.close());

  const createPlan = (patientProfileId: string, title = 'Synthetic blood pressure plan') =>
    clinician.client.post('/care-plans', {
      patientProfileId,
      title,
      description: 'Synthetic description',
      periodStart: '2026-11-01',
    });

  it('assigned clinician creates a DRAFT plan stored as a FHIR CarePlan; audited', async () => {
    const res = await createPlan(patientA.patientProfileId).expect(201);
    expect(res.body).toMatchObject({
      status: 'DRAFT',
      title: 'Synthetic blood pressure plan',
      progress: { completed: 0, total: 0 },
      canEdit: true,
    });
    const fhirPlan = await medplum.readResource('CarePlan', res.body.fhirId);
    expect(fhirPlan).toMatchObject({ status: 'draft', intent: 'plan', title: 'Synthetic blood pressure plan' });
    expect(fhirPlan.subject?.reference).toMatch(/^Patient\//);
    expect(fhirPlan.author?.reference).toMatch(/^Practitioner\//);
    expect(fhirPlan.identifier?.[0].value).toBe(res.body.id);
    const [row] = await fx.db.query(`SELECT * FROM care_plan_records WHERE id = $1`, [res.body.id]);
    expect(Object.keys(row)).not.toContain('title');
    const [event] = await fx.db.query(
      `SELECT * FROM audit_events WHERE action = 'carePlan.created' AND resource_id = $1`,
      [res.body.id],
    );
    expect(JSON.stringify(event)).not.toContain('blood pressure');
  });

  it('unassigned clinicians, coordinators, administrators and patients cannot create plans', async () => {
    await unassigned.client
      .post('/care-plans', { patientProfileId: patientA.patientProfileId, title: 'x' })
      .expect(403);
    await coordinator.client
      .post('/care-plans', { patientProfileId: patientA.patientProfileId, title: 'x' })
      .expect(403);
    await admin.client.post('/care-plans', { patientProfileId: patientA.patientProfileId, title: 'x' }).expect(403);
    await patientA.client.post('/care-plans', { patientProfileId: patientA.patientProfileId, title: 'x' }).expect(403);
  });

  it('runs the lifecycle, rejects invalid transitions and detects concurrent edits', async () => {
    const plan = (await createPlan(patientA.patientProfileId, 'Lifecycle plan').expect(201)).body;
    expect((await clinician.client.post(`/care-plans/${plan.id}/complete`)).body.code).toBe('INVALID_STATE_TRANSITION');
    await clinician.client.post(`/care-plans/${plan.id}/activate`).expect(200);
    await clinician.client.post(`/care-plans/${plan.id}/hold`).expect(200);
    await clinician.client.post(`/care-plans/${plan.id}/resume`).expect(200);
    const done = await clinician.client.post(`/care-plans/${plan.id}/complete`).expect(200);
    expect(done.body.status).toBe('COMPLETED');
    expect((await medplum.readResource('CarePlan', plan.fhirId)).status).toBe('completed');
    expect((await clinician.client.patch(`/care-plans/${plan.id}`, { title: 'Edited' })).body.code).toBe(
      'INVALID_STATE_TRANSITION',
    );

    const other = (await createPlan(patientA.patientProfileId, 'Concurrency plan').expect(201)).body;
    const current = await medplum.readResource('CarePlan', other.fhirId);
    await medplum.updateResource({ ...current, description: 'Changed in another system' }); // external edit
    const stale = await clinician.client.patch(`/care-plans/${other.id}`, { title: 'Mine' });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('CONFLICT');
    expect((await medplum.readResource('CarePlan', other.fhirId)).description).toBe('Changed in another system');
  });

  it('a plan cannot be completed while any task is still open; cancelled tasks do not block it', async () => {
    const plan = (await createPlan(patientA.patientProfileId, 'Completion rule plan').expect(201)).body;
    await clinician.client.post(`/care-plans/${plan.id}/activate`).expect(200);
    const addTask = (description: string) =>
      clinician.client
        .post(`/care-plans/${plan.id}/tasks`, { description, priority: 'routine', owner: 'CARE_TEAM' })
        .expect(201);
    const first = (await addTask('Review blood pressure log')).body;
    const second = (await addTask('Order kidney function labs')).body;

    const blocked = await clinician.client.post(`/care-plans/${plan.id}/complete`);
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('CONFLICT');
    expect(blocked.body.message).toBe('Complete or cancel the 2 open tasks before completing this care plan');

    await clinician.client.patch(`/tasks/${first.id}`, { status: 'IN_PROGRESS' }).expect(200);
    await clinician.client.patch(`/tasks/${first.id}`, { status: 'COMPLETED' }).expect(200);
    expect((await clinician.client.post(`/care-plans/${plan.id}/complete`)).body.message).toBe(
      'Complete or cancel the 1 open task before completing this care plan',
    );
    expect((await medplum.readResource('CarePlan', plan.fhirId)).status).toBe('active');

    await clinician.client.patch(`/tasks/${second.id}`, { status: 'CANCELLED' }).expect(200);
    const done = await clinician.client.post(`/care-plans/${plan.id}/complete`).expect(200);
    expect(done.body.status).toBe('COMPLETED');
  });

  it('goals and tasks are FHIR resources linked to the plan; patients complete only their own tasks', async () => {
    const plan = (await createPlan(patientA.patientProfileId, 'Activity plan').expect(201)).body;
    const goal = await clinician.client
      .post(`/care-plans/${plan.id}/goals`, {
        description: 'Walk 30 minutes daily',
        targetDate: '2026-12-31',
        priority: 'high',
      })
      .expect(201);
    const patientTask = await clinician.client
      .post(`/care-plans/${plan.id}/tasks`, {
        description: 'Record a daily walk',
        priority: 'routine',
        dueDate: '2026-11-15',
        owner: 'PATIENT',
      })
      .expect(201);
    const teamTask = await clinician.client
      .post(`/care-plans/${plan.id}/tasks`, {
        description: 'Review walking log',
        priority: 'routine',
        dueDate: '2026-11-20',
        owner: 'CARE_TEAM',
      })
      .expect(201);

    const fhirPlan = await medplum.readResource('CarePlan', plan.fhirId);
    expect(fhirPlan.goal).toHaveLength(1);
    expect(fhirPlan.activity).toHaveLength(2);
    const [taskRow] = await fx.db.query(`SELECT fhir_id FROM care_plan_items WHERE id = $1`, [patientTask.body.id]);
    const fhirTask = await medplum.readResource('Task', taskRow.fhir_id);
    expect(fhirTask).toMatchObject({
      status: 'requested',
      intent: 'plan',
      priority: 'routine',
      restriction: { period: { end: '2026-11-15' } },
    });
    expect(fhirTask.basedOn?.[0].reference).toBe(`CarePlan/${plan.fhirId}`);
    expect(fhirTask.owner?.reference).toMatch(/^Patient\//);

    // Draft plans are invisible to the patient; their tasks cannot be touched.
    expect((await patientA.client.get('/tasks/me').expect(200)).body).toEqual([]);
    await patientA.client.post(`/tasks/${patientTask.body.id}/complete`).expect(404);
    await clinician.client.post(`/care-plans/${plan.id}/activate`).expect(200);

    const mine = await patientA.client.get('/tasks/me').expect(200);
    expect(mine.body.map((t: { description: string }) => t.description)).toEqual([
      'Record a daily walk',
      'Review walking log',
    ]);
    expect(mine.body[0]).toMatchObject({ planTitle: 'Activity plan', owner: 'PATIENT', status: 'REQUESTED' });

    // Patient rules.
    await patientA.client.post(`/tasks/${teamTask.body.id}/complete`).expect(403);
    await patientA.client.patch(`/tasks/${patientTask.body.id}`, { status: 'CANCELLED' }).expect(403);
    await patientA.client.patch(`/tasks/${patientTask.body.id}`, { description: 'changed' }).expect(403);
    await patientB.client.post(`/tasks/${patientTask.body.id}/complete`).expect(403);

    await clinician.client.post(`/care-plans/${plan.id}/hold`).expect(200);
    expect((await patientA.client.post(`/tasks/${patientTask.body.id}/complete`)).body.code).toBe(
      'INVALID_STATE_TRANSITION',
    );
    await clinician.client.post(`/care-plans/${plan.id}/resume`).expect(200);

    const completed = await patientA.client.post(`/tasks/${patientTask.body.id}/complete`).expect(200);
    expect(completed.body.status).toBe('COMPLETED');
    expect((await medplum.readResource('Task', taskRow.fhir_id)).status).toBe('completed');
    expect((await clinician.client.patch(`/tasks/${patientTask.body.id}`, { status: 'IN_PROGRESS' })).body.code).toBe(
      'INVALID_STATE_TRANSITION',
    );

    const detail = await clinician.client.get(`/care-plans/${plan.id}`).expect(200);
    expect(detail.body.progress).toEqual({ completed: 1, total: 2 });
    expect(detail.body.goals[0]).toMatchObject({
      description: 'Walk 30 minutes daily',
      status: 'ACTIVE',
      targetDate: '2026-12-31',
      priority: 'high',
    });
    await clinician.client.patch(`/goals/${goal.body.id}`, { status: 'COMPLETED' }).expect(200);
    expect((await clinician.client.patch(`/goals/${goal.body.id}`, { status: 'ACTIVE' })).body.code).toBe(
      'INVALID_STATE_TRANSITION',
    );

    const events = await fx.db.query(`SELECT action FROM audit_events WHERE resource_id = $1 ORDER BY occurred_at`, [
      plan.id,
    ]);
    expect(events.map((e: { action: string }) => e.action)).toEqual(
      expect.arrayContaining(['goal.created', 'task.created', 'task.completed', 'goal.updated']),
    );
  });

  it('enforces read isolation: Patient A vs B, unassigned clinician, coordinator, admin, drafts hidden from patients', async () => {
    const planB = (await createPlan(patientB.patientProfileId, 'Ben plan').expect(201)).body;
    await clinician.client.post(`/care-plans/${planB.id}/activate`).expect(200);
    await patientA.client.get(`/care-plans/${planB.id}`).expect(403);
    await patientA.client.get(`/patients/${patientB.patientProfileId}/care-plans`).expect(403);
    await unassigned.client.get(`/care-plans/${planB.id}`).expect(403);
    await coordinator.client.get(`/care-plans/${planB.id}`).expect(403);
    await admin.client.get(`/care-plans/${planB.id}`).expect(403);
    await patientB.client.get(`/care-plans/${planB.id}`).expect(200);

    const plansA = await patientA.client.get(`/patients/${patientA.patientProfileId}/care-plans`).expect(200);
    expect(plansA.body.every((p: { status: string }) => p.status !== 'DRAFT')).toBe(true);
    const clinicianView = await clinician.client.get(`/patients/${patientA.patientProfileId}/care-plans`).expect(200);
    expect(clinicianView.body.some((p: { status: string }) => p.status === 'DRAFT')).toBe(true);

    const list = await clinician.client.get(`/care-plans?organizationId=${org}&status=ACTIVE`).expect(200);
    expect(list.body.total).toBeGreaterThanOrEqual(2);
    await unassigned.client
      .get(`/care-plans?organizationId=${org}`)
      .expect(200)
      .then((r) => expect(r.body.total).toBe(0));
    await coordinator.client.get(`/care-plans?organizationId=${org}`).expect(403);
  });

  it('a clinician loses access when the assignment ends', async () => {
    const plan = (await createPlan(patientB.patientProfileId, 'Access plan').expect(201)).body;
    const team = await coordinator.client.get(`/patients/${patientB.patientProfileId}/care-team`).expect(200);
    await coordinator.client
      .send('delete', `/patients/${patientB.patientProfileId}/care-team/${team.body.active[0].assignmentId}`, {
        reason: 'Transferred',
      })
      .expect(204);
    await clinician.client.get(`/care-plans/${plan.id}`).expect(403);
  });
});

describe('Care plans in integration-disabled mode (e2e)', () => {
  it('responds 503 INTEGRATION_DISABLED and leaves no local reference', async () => {
    const app = await createTestApp();
    const fx = new Fixtures(app);
    const org = await fx.organization('Disabled');
    await fx.consentDocument(org, 'TREATMENT');
    const coordinator = await fx.loggedIn(org, 'COORDINATOR');
    const clinician = await fx.loggedIn(org, 'CLINICIAN');
    const patient = await fx.onboardedPatient(org, coordinator.client);
    await coordinator.client
      .post(`/patients/${patient.patientProfileId}/care-team`, {
        memberUserId: clinician.id,
        responsibility: 'CLINICIAN',
        reason: 'Primary care',
      })
      .expect(201);
    const res = await clinician.client.post('/care-plans', {
      patientProfileId: patient.patientProfileId,
      title: 'Plan',
    });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('INTEGRATION_DISABLED');
    const [{ count }] = await fx.db.query(
      `SELECT count(*)::int AS count FROM care_plan_records WHERE patient_profile_id = $1`,
      [patient.patientProfileId],
    );
    expect(count).toBe(0);
    expect((await patient.client.get('/tasks/me')).body.code).toBe('INTEGRATION_DISABLED');
    await app.close();
  });
});
