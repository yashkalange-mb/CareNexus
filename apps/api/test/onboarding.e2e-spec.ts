import type { NestExpressApplication } from '@nestjs/platform-express';
import { OutboxService } from '../src/outbox/outbox.service';
import { createTestApp } from './support/app';
import { TestClient } from './support/client';
import { Fixtures, syntheticEmail, TEST_PASSWORD } from './support/fixtures';

describe('Patient onboarding & consent prerequisites (e2e)', () => {
  let app: NestExpressApplication;
  let fx: Fixtures;
  let orgA: string;
  let orgB: string;
  let coordinator: Awaited<ReturnType<Fixtures['loggedIn']>>;
  let treatment: { documentId: string; versionId: string };
  let privacy: { documentId: string; versionId: string };

  beforeAll(async () => {
    app = await createTestApp();
    fx = new Fixtures(app);
    orgA = await fx.organization('Alpha');
    orgB = await fx.organization('Beta');
    coordinator = await fx.loggedIn(orgA, 'COORDINATOR');
    treatment = await fx.consentDocument(orgA, 'TREATMENT');
    privacy = await fx.consentDocument(orgA, 'PRIVACY_NOTICE');
    await fx.consentDocument(orgA, 'COMMUNICATIONS', false);
  });
  afterAll(async () => app.close());

  const invite = (client: TestClient, organizationId = orgA, email = syntheticEmail('invitee')) =>
    client.post('/invitations', { organizationId, givenName: 'Synthetic', familyName: 'Invitee', email });

  const caseStatus = async (caseId: string) =>
    (await fx.db.query(`SELECT status FROM onboarding_cases WHERE id = $1`, [caseId]))[0].status;

  describe('invitations', () => {
    it('coordinator invites: case INVITED, email sent, token not returned, audited', async () => {
      const email = syntheticEmail('inv');
      const res = await invite(coordinator.client, orgA, email).expect(201);
      expect(res.body).toMatchObject({ status: 'PENDING', deliveryStatus: 'SENT', email });
      expect(JSON.stringify(res.body)).not.toMatch(/token/i);
      expect(await caseStatus(res.body.caseId)).toBe('INVITED');
      const token = fx.latestInvitationToken(email);
      const [stored] = await fx.db.query(`SELECT token_hash FROM patient_invitations WHERE id = $1`, [res.body.id]);
      expect(stored.token_hash).not.toContain(token);
      const [event] = await fx.db.query(
        `SELECT * FROM audit_events WHERE action = 'invitation.created' AND resource_id = $1`,
        [res.body.id],
      );
      expect(event.actor_user_id).toBe(coordinator.id);
    });

    it('rejects inviters without permission in the organization', async () => {
      const clinician = await fx.loggedIn(orgA, 'CLINICIAN');
      const patient = await fx.loggedIn(orgA, 'PATIENT');
      const coordinatorB = await fx.loggedIn(orgB, 'COORDINATOR');
      await invite(clinician.client).expect(403);
      await invite(patient.client).expect(403);
      await invite(coordinatorB.client, orgA).expect(403);
    });

    it('validates tokens before revealing anything', async () => {
      const anon = new TestClient(app);
      const bad = await anon.post('/invitations/inspect', { token: 'A'.repeat(43) });
      expect(bad.status).toBe(400);
      expect(bad.body.code).toBe('INVITATION_INVALID');
      expect(JSON.stringify(bad.body)).not.toMatch(/Synthetic/);
      const email = syntheticEmail('inspect');
      await invite(coordinator.client, orgA, email).expect(201);
      const ok = await anon.post('/invitations/inspect', { token: fx.latestInvitationToken(email) }).expect(200);
      expect(ok.body).toMatchObject({
        organizationName: 'Synthetic Alpha',
        givenName: 'Synthetic',
        accountExists: false,
      });
      expect(ok.body.email).not.toBe(email);
    });

    it('rejects expired, revoked, superseded and reused tokens', async () => {
      const anon = new TestClient(app);
      const accept = (token: string) =>
        anon.post('/invitations/accept', { token, password: TEST_PASSWORD, acceptTerms: true });

      const expiredEmail = syntheticEmail('expired');
      const expired = await invite(coordinator.client, orgA, expiredEmail).expect(201);
      await fx.db.query(`UPDATE patient_invitations SET expires_at = now() - interval '1 minute' WHERE id = $1`, [
        expired.body.id,
      ]);
      expect((await accept(fx.latestInvitationToken(expiredEmail))).body.code).toBe('INVITATION_INVALID');
      expect(await caseStatus(expired.body.caseId)).toBe('INVITED');

      const revokedEmail = syntheticEmail('revoked');
      const revoked = await invite(coordinator.client, orgA, revokedEmail).expect(201);
      await coordinator.client.post(`/invitations/${revoked.body.id}/revoke`).expect(200);
      expect((await accept(fx.latestInvitationToken(revokedEmail))).status).toBe(400);

      const resentEmail = syntheticEmail('resent');
      const original = await invite(coordinator.client, orgA, resentEmail).expect(201);
      const oldToken = fx.latestInvitationToken(resentEmail);
      await coordinator.client.post(`/invitations/${original.body.id}/resend`).expect(201);
      expect((await accept(oldToken)).status).toBe(400);
      const newToken = fx.latestInvitationToken(resentEmail);
      await accept(newToken).then((r) => expect(r.status).toBe(200));
      const reuse = await accept(newToken);
      expect(reuse.status).toBe(400);
      expect(reuse.body.code).toBe('INVITATION_INVALID');
    });

    it('accepting creates one PATIENT membership; verification advances to INFORMATION_PENDING', async () => {
      const email = syntheticEmail('newpatient');
      const created = await invite(coordinator.client, orgA, email).expect(201);
      const client = new TestClient(app);
      const res = await client
        .post('/invitations/accept', {
          token: fx.latestInvitationToken(email),
          password: TEST_PASSWORD,
          acceptTerms: true,
        })
        .expect(200);
      expect(res.body).toEqual({ status: 'EMAIL_PENDING', requiresEmailVerification: true, email });
      await client.post('/auth/verify-email', { email, code: fx.latestOtp(email) }).expect(200);
      expect(await caseStatus(created.body.caseId)).toBe('INFORMATION_PENDING');
      const memberships = await fx.db.query(
        `SELECT m.role, m.organization_id FROM organization_memberships m JOIN users u ON u.id = m.user_id WHERE u.email = $1`,
        [email],
      );
      expect(memberships).toEqual([{ role: 'PATIENT', organization_id: orgA }]);
      const transitions = await fx.db.query(
        `SELECT to_status, actor_kind FROM onboarding_transitions WHERE case_id = $1 ORDER BY created_at`,
        [created.body.caseId],
      );
      expect(transitions.map((t: { to_status: string }) => t.to_status)).toEqual([
        'INVITED',
        'EMAIL_PENDING',
        'EMAIL_VERIFIED',
        'INFORMATION_PENDING',
      ]);
    });

    it('refuses acceptance by a signed-in user with a different email', async () => {
      const email = syntheticEmail('target');
      await invite(coordinator.client, orgA, email).expect(201);
      const other = await fx.user([], 'other');
      const client = new TestClient(app);
      await client.login(other.email, other.password).expect(200);
      await client.post('/invitations/accept', { token: fx.latestInvitationToken(email) }).expect(403);
      const [m] = await fx.db.query(`SELECT count(*)::int AS n FROM organization_memberships WHERE user_id = $1`, [
        other.id,
      ]);
      expect(m.n).toBe(0);
    });
  });

  describe('information, review and activation', () => {
    async function informationPendingPatient() {
      const email = syntheticEmail('flow');
      const created = await invite(coordinator.client, orgA, email).expect(201);
      const client = new TestClient(app);
      await client
        .post('/invitations/accept', {
          token: fx.latestInvitationToken(email),
          password: TEST_PASSWORD,
          acceptTerms: true,
        })
        .expect(200);
      await client.post('/auth/verify-email', { email, code: fx.latestOtp(email) }).expect(200);
      await client.login(email, TEST_PASSWORD).expect(200);
      return { client, caseId: created.body.caseId as string, email };
    }
    const fullDraft = {
      givenName: 'Synthetic',
      familyName: 'Flow',
      birthDate: '1990-01-31',
      phone: '+15550100777',
      preferredLanguage: 'en',
      communicationPreference: 'SMS',
    };

    it('rejects attempts to set status through the draft endpoint', async () => {
      const { client } = await informationPendingPatient();
      const res = await client.patch('/onboarding/me', { status: 'ACTIVE' });
      expect(res.status).toBe(400);
      expect(res.body.details).toEqual([{ path: 'status', issue: 'object.unknown' }]);
    });

    it('saves and resumes partial information; incomplete submission lists missing fields', async () => {
      const { client, caseId } = await informationPendingPatient();
      await client.patch('/onboarding/me', { givenName: 'Synthetic', familyName: 'Partial' }).expect(200);
      const resumed = await client.get('/onboarding/me').expect(200);
      expect(resumed.body.draft).toMatchObject({ givenName: 'Synthetic', familyName: 'Partial' });
      const submit = await client.post('/onboarding/me/submit');
      expect(submit.status).toBe(400);
      expect(submit.body.details.map((d: { path: string }) => d.path)).toEqual(
        expect.arrayContaining(['birthDate', 'phone']),
      );
      expect(await caseStatus(caseId)).toBe('INFORMATION_PENDING');
    });

    it('runs review → corrections → resubmission → approval → consent → activation with audit', async () => {
      const { client, caseId } = await informationPendingPatient();
      await client.patch('/onboarding/me', fullDraft).expect(200);
      await client.post('/onboarding/me/submit').expect(200);
      expect(await caseStatus(caseId)).toBe('IDENTITY_REVIEW_PENDING');
      expect((await client.patch('/onboarding/me', { phone: '+15550100778' })).body.code).toBe(
        'INVALID_STATE_TRANSITION',
      );

      // Out-of-order and unauthorized staff actions.
      expect((await coordinator.client.post(`/onboarding/${caseId}/activate`)).body.code).toBe(
        'INVALID_STATE_TRANSITION',
      );
      const clinician = await fx.loggedIn(orgA, 'CLINICIAN');
      await clinician.client.post(`/onboarding/${caseId}/approve-review`, {}).expect(403);
      await client.post(`/onboarding/${caseId}/approve-review`, {}).expect(403);

      await coordinator.client
        .post(`/onboarding/${caseId}/request-corrections`, { reason: 'Please confirm the phone number' })
        .expect(200);
      const corrected = await client.get('/onboarding/me').expect(200);
      expect(corrected.body).toMatchObject({
        status: 'INFORMATION_PENDING',
        correctionsRequestedReason: 'Please confirm the phone number',
      });
      await client.patch('/onboarding/me', { phone: '+15550100779' }).expect(200);
      await client.post('/onboarding/me/submit').expect(200);
      await coordinator.client
        .post(`/onboarding/${caseId}/approve-review`, { note: 'Checked against appointment record' })
        .expect(200);
      expect(await caseStatus(caseId)).toBe('CONSENT_PENDING');

      // Consent decisions: staff cannot decide; only current versions; required set completes the step.
      await coordinator.client
        .post('/consent-decisions', { documentVersionId: treatment.versionId, decision: 'ACCEPTED' })
        .expect(403);
      await client
        .post('/consent-decisions', { documentVersionId: treatment.versionId, decision: 'ACCEPTED' })
        .expect(201);
      expect(await caseStatus(caseId)).toBe('CONSENT_PENDING');
      await client
        .post('/consent-decisions', { documentVersionId: privacy.versionId, decision: 'ACCEPTED' })
        .expect(201);
      expect(await caseStatus(caseId)).toBe('READY_FOR_ACTIVATION');

      // Patients cannot activate themselves.
      await client.post(`/onboarding/${caseId}/activate`).expect(403);
      const activated = await coordinator.client.post(`/onboarding/${caseId}/activate`).expect(200);
      expect(activated.body).toMatchObject({ status: 'ACTIVE', fhirSync: { status: 'PENDING' } });
      const [profile] = await fx.db.query(
        `SELECT p.status FROM patient_profiles p JOIN onboarding_cases c ON c.patient_profile_id = p.id WHERE c.id = $1`,
        [caseId],
      );
      expect(profile.status).toBe('ACTIVE');
      const [event] = await fx.db.query(
        `SELECT * FROM audit_events WHERE action = 'onboarding.activated' AND resource_id = $1`,
        [caseId],
      );
      expect(event).toMatchObject({ actor_user_id: coordinator.id, organization_id: orgA });
      const [outbox] = await fx.db.query(
        `SELECT status FROM outbox_events WHERE type = 'fhir.patient.ensure' AND aggregate_id = $1`,
        [activated.body.patientProfileId],
      );
      expect(outbox.status).toBe('PENDING');

      // With the integration disabled the FHIR Patient is NOT created and the failure is recorded, not hidden.
      await app.get(OutboxService).processDue(100);
      const [after] = await fx.db.query(
        `SELECT status, last_error_class FROM outbox_events WHERE type = 'fhir.patient.ensure' AND aggregate_id = $1`,
        [activated.body.patientProfileId],
      );
      expect(after).toEqual({ status: 'FAILED', last_error_class: 'disabled' });
      const detail = await coordinator.client.get(`/onboarding/${caseId}`).expect(200);
      expect(detail.body.fhirSync).toEqual({ status: 'FAILED', errorClass: 'disabled' });
      expect(detail.body.draft).toMatchObject({ familyName: 'Flow' });
    });

    it('rejects consent decisions outside the consent step and on non-current versions', async () => {
      const { client } = await informationPendingPatient();
      const early = await client.post('/consent-decisions', {
        documentVersionId: treatment.versionId,
        decision: 'ACCEPTED',
      });
      expect(early.body.code).toBe('INVALID_STATE_TRANSITION');
      const [draft] = await fx.db.query(
        `INSERT INTO consent_document_versions (document_id, version, status, content, content_hash, policy_version)
         VALUES ($1, 99, 'DRAFT', 'draft', repeat('a', 64), 'x') RETURNING id`,
        [treatment.documentId],
      );
      const notCurrent = await client.post('/consent-decisions', { documentVersionId: draft.id, decision: 'ACCEPTED' });
      expect(notCurrent.status).toBe(409);
      await fx.db.query(`DELETE FROM consent_document_versions WHERE id = $1`, [draft.id]);
    });

    it('rejection and cancellation are terminal', async () => {
      const { client, caseId } = await informationPendingPatient();
      await client.patch('/onboarding/me', fullDraft).expect(200);
      await client.post('/onboarding/me/submit').expect(200);
      await coordinator.client
        .post(`/onboarding/${caseId}/reject-review`, { reason: 'Could not match records' })
        .expect(200);
      expect((await coordinator.client.post(`/onboarding/${caseId}/approve-review`, {})).body.code).toBe(
        'INVALID_STATE_TRANSITION',
      );
      expect((await coordinator.client.post(`/onboarding/${caseId}/cancel`, { reason: 'duplicate' })).body.code).toBe(
        'INVALID_STATE_TRANSITION',
      );

      const other = await invite(coordinator.client).expect(201);
      await coordinator.client
        .post(`/onboarding/${other.body.caseId}/cancel`, { reason: 'Invited in error' })
        .expect(200);
      expect(await caseStatus(other.body.caseId)).toBe('CANCELLED');
    });
  });

  describe('queue and isolation', () => {
    it('lists cases with filters and search, scoped to the organization', async () => {
      const res = await coordinator.client
        .get(`/onboarding/queue?organizationId=${orgA}&filter=AWAITING_PATIENT&pageSize=5`)
        .expect(200);
      expect(res.body.items.length).toBeLessThanOrEqual(5);
      for (const item of res.body.items)
        expect(['INVITED', 'EMAIL_PENDING', 'EMAIL_VERIFIED', 'INFORMATION_PENDING']).toContain(item.status);
      const coordinatorB = await fx.loggedIn(orgB, 'COORDINATOR');
      await coordinatorB.client.get(`/onboarding/queue?organizationId=${orgA}`).expect(403);
      await coordinatorB.client.get(`/onboarding/${res.body.items[0].id}`).expect(404);
    });

    it('the full onboarding helper produces an active patient', async () => {
      const patient = await fx.onboardedPatient(orgA, coordinator.client, { label: 'Helper' });
      expect(await caseStatus(patient.caseId)).toBe('ACTIVE');
      const consent = await patient.client.get('/consent/me').expect(200);
      expect(consent.body.documents.filter((d: { status: string }) => d.status === 'ACCEPTED')).toHaveLength(2);
      expect(consent.body.history).toHaveLength(2);
    });
  });

  describe('consent record integrity', () => {
    it('published versions and decisions cannot be altered', async () => {
      await expect(
        fx.db.query(`UPDATE consent_document_versions SET content = 'tampered' WHERE id = $1`, [treatment.versionId]),
      ).rejects.toThrow(/immutable/);
      const [decision] = await fx.db.query(`SELECT id FROM consent_decisions LIMIT 1`);
      await expect(
        fx.db.query(`UPDATE consent_decisions SET decision = 'DECLINED' WHERE id = $1`, [decision.id]),
      ).rejects.toThrow(/append-only/);
    });
  });
});
