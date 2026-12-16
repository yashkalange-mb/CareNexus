import type { NestExpressApplication } from '@nestjs/platform-express';
import { createTestApp } from './support/app';
import { Fixtures } from './support/fixtures';

describe('Patient management & care team (e2e)', () => {
  let app: NestExpressApplication;
  let fx: Fixtures;
  let orgA: string;
  let orgB: string;
  let coordinator: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let clinician: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let otherClinician: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let admin: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let patientA: Awaited<ReturnType<Fixtures['onboardedPatient']>>;
  let patientB: Awaited<ReturnType<Fixtures['onboardedPatient']>>;

  beforeAll(async () => {
    app = await createTestApp();
    fx = new Fixtures(app);
    orgA = await fx.organization('Alpha');
    orgB = await fx.organization('Beta');
    await fx.consentDocument(orgA, 'TREATMENT');
    coordinator = await fx.loggedIn(orgA, 'COORDINATOR');
    clinician = await fx.loggedIn(orgA, 'CLINICIAN', 'clinician');
    otherClinician = await fx.loggedIn(orgA, 'CLINICIAN', 'otherclin');
    admin = await fx.loggedIn(orgA, 'ADMIN');
    patientA = await fx.onboardedPatient(orgA, coordinator.client, { label: 'Anna' });
    patientB = await fx.onboardedPatient(orgA, coordinator.client, { label: 'Bert' });
    await coordinator.client
      .post(`/patients/${patientA.patientProfileId}/care-team`, {
        memberUserId: clinician.id,
        responsibility: 'PRIMARY_CLINICIAN',
        reason: 'Primary care',
      })
      .expect(201);
  });
  afterAll(async () => app.close());

  describe('directory', () => {
    it('coordinators see the organization; search, filter and pagination are server-side', async () => {
      const all = await coordinator.client.get(`/patients?organizationId=${orgA}&pageSize=1`).expect(200);
      expect(all.body.items).toHaveLength(1);
      expect(all.body.total).toBeGreaterThanOrEqual(2);
      const search = await coordinator.client.get(`/patients?organizationId=${orgA}&search=anna`).expect(200);
      expect(search.body.items.map((i: { id: string }) => i.id)).toEqual([patientA.patientProfileId]);
      expect(search.body.items[0].careTeam).toEqual([
        { fullName: 'Synthetic clinician', responsibility: 'PRIMARY_CLINICIAN' },
      ]);
      const active = await coordinator.client
        .get(`/patients?organizationId=${orgA}&onboardingStatus=ACTIVE`)
        .expect(200);
      expect(active.body.items.every((i: { onboardingStatus: string }) => i.onboardingStatus === 'ACTIVE')).toBe(true);
    });

    it('clinicians see only patients assigned to them', async () => {
      const res = await clinician.client.get(`/patients?organizationId=${orgA}`).expect(200);
      expect(res.body.items.map((i: { id: string }) => i.id)).toEqual([patientA.patientProfileId]);
      expect(res.body.total).toBe(1);
      const none = await otherClinician.client.get(`/patients?organizationId=${orgA}`).expect(200);
      expect(none.body.total).toBe(0);
    });

    it('patients and administrators cannot use the directory', async () => {
      await patientA.client.get(`/patients?organizationId=${orgA}`).expect(403);
      await admin.client.get(`/patients?organizationId=${orgA}`).expect(403);
    });
  });

  describe('profile access and isolation', () => {
    it('patient reads own profile (onboarding demographics before FHIR sync), audited', async () => {
      const res = await patientA.client.get('/patients/me').expect(200);
      expect(res.body).toMatchObject({
        id: patientA.patientProfileId,
        demographicsSource: 'onboarding',
        fhir: { status: 'PENDING' },
      });
      expect(res.body.demographics).toMatchObject({ familyName: 'Anna', birthDate: '1985-04-12' });
      const [event] = await fx.db.query(
        `SELECT * FROM audit_events WHERE action = 'patient.viewed' AND actor_user_id = $1`,
        [patientA.userId],
      );
      expect(event).toMatchObject({ resource_id: patientA.patientProfileId, policy_decision: 'PATIENT:self' });
    });

    it('Patient A cannot read Patient B; IDOR by id is blocked', async () => {
      await patientA.client.get(`/patients/${patientB.patientProfileId}`).expect(403);
      await patientA.client.get(`/patients/${patientB.patientProfileId}/care-team`).expect(403);
    });

    it('assigned clinician can read; unassigned clinician cannot (audited)', async () => {
      await clinician.client.get(`/patients/${patientA.patientProfileId}`).expect(200);
      await otherClinician.client.get(`/patients/${patientA.patientProfileId}`).expect(403);
      const [denied] = await fx.db.query(
        `SELECT * FROM audit_events WHERE action = 'authorization.denied' AND actor_user_id = $1 AND resource_id = $2`,
        [otherClinician.id, patientA.patientProfileId],
      );
      expect(denied.metadata).toEqual({ requestedAction: 'patient.profile.read' });
    });

    it('administrators get no implicit access to patient records', async () => {
      await admin.client.get(`/patients/${patientA.patientProfileId}`).expect(403);
    });

    it('other organizations see not-found', async () => {
      const coordinatorB = await fx.loggedIn(orgB, 'COORDINATOR');
      const clinicianB = await fx.loggedIn(orgB, 'CLINICIAN');
      await coordinatorB.client.get(`/patients/${patientA.patientProfileId}`).expect(404);
      await clinicianB.client.get(`/patients/${patientA.patientProfileId}/care-team`).expect(404);
    });

    it('activity history is available to assigned clinicians without clinical content', async () => {
      const res = await clinician.client.get(`/patients/${patientA.patientProfileId}/activity`).expect(200);
      const actions = res.body.items.map((i: { action: string }) => i.action);
      expect(actions).toEqual(expect.arrayContaining(['careTeam.assigned', 'onboarding.activated']));
      expect(JSON.stringify(res.body)).not.toMatch(/1985-04-12|Anna|\+1555/);
      await patientA.client.get(`/patients/${patientA.patientProfileId}/activity`).expect(403);
    });
  });

  describe('self-service', () => {
    it('rejects protected fields', async () => {
      for (const body of [{ organizationId: orgB }, { status: 'ACTIVE' }, { birthDate: '2000-01-01' }]) {
        const res = await patientA.client.patch('/patients/me', body);
        expect(res.status).toBe(400);
      }
    });

    it('updates the communication preference; FHIR-backed fields need a synced record', async () => {
      const res = await patientA.client.patch('/patients/me', { communicationPreference: 'PHONE' }).expect(200);
      expect(res.body.communicationPreference).toBe('PHONE');
      const phone = await patientA.client.patch('/patients/me', { phone: '+15550100999' });
      expect(phone.status).toBe(409);
    });
  });

  describe('care team', () => {
    it('clinicians cannot assign themselves; coordinators assign valid members only', async () => {
      await otherClinician.client
        .post(`/patients/${patientB.patientProfileId}/care-team`, {
          memberUserId: otherClinician.id,
          responsibility: 'CLINICIAN',
          reason: 'self',
        })
        .expect(403);
      const clinicianB = await fx.user([{ organizationId: orgB, role: 'CLINICIAN' }], 'bclin');
      const wrongOrg = await coordinator.client.post(`/patients/${patientB.patientProfileId}/care-team`, {
        memberUserId: clinicianB.id,
        responsibility: 'CLINICIAN',
        reason: 'test',
      });
      expect(wrongOrg.status).toBe(400);
      const wrongRole = await coordinator.client.post(`/patients/${patientB.patientProfileId}/care-team`, {
        memberUserId: coordinator.id,
        responsibility: 'PRIMARY_CLINICIAN',
        reason: 'test',
      });
      expect(wrongRole.status).toBe(400);
      const dup = await coordinator.client.post(`/patients/${patientA.patientProfileId}/care-team`, {
        memberUserId: clinician.id,
        responsibility: 'CLINICIAN',
        reason: 'dup',
      });
      expect(dup.status).toBe(409);
    });

    it('ending an assignment removes access immediately and keeps history', async () => {
      const assigned = await coordinator.client
        .post(`/patients/${patientB.patientProfileId}/care-team`, {
          memberUserId: otherClinician.id,
          responsibility: 'CLINICIAN',
          reason: 'Cover for leave',
        })
        .expect(201);
      await otherClinician.client.get(`/patients/${patientB.patientProfileId}`).expect(200);
      const mine = await otherClinician.client.get('/care-team/me/patients').expect(200);
      expect(mine.body.map((p: { patientProfileId: string }) => p.patientProfileId)).toContain(
        patientB.patientProfileId,
      );

      const end = await coordinator.client.send(
        'delete',
        `/patients/${patientB.patientProfileId}/care-team/${assigned.body.assignmentId}`,
        { reason: 'Leave ended' },
      );
      expect(end.status).toBe(204);
      await otherClinician.client.get(`/patients/${patientB.patientProfileId}`).expect(403);
      const team = await coordinator.client.get(`/patients/${patientB.patientProfileId}/care-team`).expect(200);
      expect(team.body.history[0]).toMatchObject({ userId: otherClinician.id, endReason: 'Leave ended' });
      const events = await fx.db.query(
        `SELECT action FROM audit_events WHERE resource_id = $1 AND action LIKE 'careTeam.%'`,
        [patientB.patientProfileId],
      );
      expect(events.map((e: { action: string }) => e.action).sort()).toEqual(['careTeam.assigned', 'careTeam.ended']);
    });

    it('patients see their active team without staff-only reasons', async () => {
      const res = await patientA.client.get(`/patients/${patientA.patientProfileId}/care-team`).expect(200);
      expect(res.body.active).toHaveLength(1);
      expect(res.body.active[0]).toMatchObject({
        fullName: 'Synthetic clinician',
        responsibility: 'PRIMARY_CLINICIAN',
        assignmentReason: '',
      });
      expect(res.body.history).toEqual([]);
    });

    it('queues CareTeam synchronisation, which waits for the FHIR Patient', async () => {
      const [event] = await fx.db.query(
        `SELECT * FROM outbox_events WHERE type = 'fhir.careteam.sync' AND aggregate_id = $1`,
        [patientA.patientProfileId],
      );
      expect(event.status).toBe('PENDING');
    });

    it('staff directory lists assignable members by role', async () => {
      const res = await coordinator.client.get(`/organizations/${orgA}/staff?role=CLINICIAN`).expect(200);
      expect(res.body.map((s: { userId: string }) => s.userId)).toEqual(
        expect.arrayContaining([clinician.id, otherClinician.id]),
      );
      await patientA.client.get(`/organizations/${orgA}/staff`).expect(403);
    });
  });
});
