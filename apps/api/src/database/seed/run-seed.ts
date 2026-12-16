/* eslint-disable no-console -- CLI script: prints the seeded accounts for the developer. */
/**
 * DEVELOPMENT-ONLY seed with obviously synthetic data (example.test addresses, "Synthetic" names).
 *
 *   SEED_PASSWORD='choose-a-dev-password-123' npm run seed -w apps/api
 *
 * - Refuses to run when NODE_ENV=production.
 * - Idempotent: re-running leaves existing seeded rows untouched.
 * - Accounts use SEED_PASSWORD; if unset a random password is generated and printed once to the terminal.
 * - When MEDPLUM_MODE=enabled it also creates FHIR Patients and a sample care plan through the normal services;
 *   otherwise clinical data is skipped (nothing is faked).
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { randomBytes } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { AppModule } from '../../app.module';
import type { Actor, Role } from '../../authorization/roles';
import { CarePlansService } from '../../care-plans/care-plans.service';
import { PasswordHasher } from '../../identity/crypto/password-hasher.service';
import { MedplumGateway } from '../../medplum/medplum.gateway';
import { OutboxService } from '../../outbox/outbox.service';

const ORG = { name: 'Synthetic Health Network', slug: 'synthetic-health' };
const OTHER_ORG = { name: 'Synthetic Community Clinic', slug: 'synthetic-community' };

const STAFF: Array<{ email: string; name: string; role: Role }> = [
  { email: 'admin@carenexus.test', name: 'Synthetic Admin Avery', role: 'ADMIN' },
  { email: 'coordinator@carenexus.test', name: 'Synthetic Coordinator Cole', role: 'COORDINATOR' },
  { email: 'clinician@carenexus.test', name: 'Dr Synthetic Ada', role: 'CLINICIAN' },
  { email: 'clinician2@carenexus.test', name: 'Dr Synthetic Ben', role: 'CLINICIAN' },
];

type Stage = 'ACTIVE' | 'CONSENT_PENDING' | 'IDENTITY_REVIEW_PENDING' | 'INFORMATION_PENDING' | 'INVITED';
const PATIENTS: Array<{ email: string; given: string; family: string; stage: Stage; birthDate: string }> = [
  {
    email: 'patient.alex@carenexus.test',
    given: 'Alex',
    family: 'Synthetic',
    stage: 'ACTIVE',
    birthDate: '1979-03-14',
  },
  {
    email: 'patient.drew@carenexus.test',
    given: 'Drew',
    family: 'Synthetic',
    stage: 'CONSENT_PENDING',
    birthDate: '1988-07-02',
  },
  {
    email: 'patient.blair@carenexus.test',
    given: 'Blair',
    family: 'Synthetic',
    stage: 'IDENTITY_REVIEW_PENDING',
    birthDate: '1992-11-21',
  },
  {
    email: 'patient.emery@carenexus.test',
    given: 'Emery',
    family: 'Synthetic',
    stage: 'INFORMATION_PENDING',
    birthDate: '2001-05-09',
  },
  {
    email: 'patient.casey@carenexus.test',
    given: 'Casey',
    family: 'Synthetic',
    stage: 'INVITED',
    birthDate: '1970-01-30',
  },
];
const PATH: Stage[] = ['INVITED', 'INFORMATION_PENDING', 'IDENTITY_REVIEW_PENDING', 'CONSENT_PENDING', 'ACTIVE'];

const DOCS = [
  {
    type: 'TREATMENT',
    title: 'Consent to care coordination',
    required: true,
    content:
      'SYNTHETIC DEMO TEXT. I agree that my care team may coordinate my care using CareNexus, including creating care plans, goals and tasks. This is not a real legal document.',
  },
  {
    type: 'PRIVACY_NOTICE',
    title: 'Privacy notice',
    required: true,
    content:
      'SYNTHETIC DEMO TEXT. This notice explains how CareNexus processes personal data for care coordination. This is not a real privacy notice.',
  },
  {
    type: 'COMMUNICATIONS',
    title: 'Optional email updates',
    required: false,
    content:
      'SYNTHETIC DEMO TEXT. I agree to receive optional email updates such as new task notices. This is not a real legal document.',
  },
];

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production')
    throw new Error('The seed is development-only and refuses to run in production.');
  const password = process.env.SEED_PASSWORD ?? randomBytes(12).toString('base64url') + '1a';
  if (password.length < 12) throw new Error('SEED_PASSWORD must be at least 12 characters');

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const ds = app.get(DataSource);
    const hash = await app.get(PasswordHasher).hash(password);
    const ids = await ds.transaction(async (em) => {
      const org = await upsertOrg(em, ORG);
      await upsertOrg(em, OTHER_ORG);
      const staff: Record<string, string> = {};
      for (const s of STAFF)
        staff[s.role + (s.email.includes('2') ? '2' : '')] = await upsertUser(em, s.email, s.name, hash, org, s.role);
      const docVersions: Record<string, string> = {};
      for (const d of DOCS) docVersions[d.type] = await upsertConsentDoc(em, org, d, staff.ADMIN);
      const patients: Record<string, { userId: string; profileId: string }> = {};
      for (const p of PATIENTS)
        patients[p.given] = await upsertPatient(em, org, p, hash, staff.COORDINATOR, docVersions);
      await em.query(
        `INSERT INTO care_team_assignments (organization_id, patient_profile_id, member_user_id, member_role, responsibility, assigned_by_user_id, assignment_reason)
         SELECT $1::uuid, $2::uuid, $3::uuid, 'CLINICIAN', 'PRIMARY_CLINICIAN', $4::uuid, 'Seeded primary clinician'
          WHERE NOT EXISTS (SELECT 1 FROM care_team_assignments WHERE patient_profile_id = $2 AND member_user_id = $3 AND ended_at IS NULL)`,
        [org, patients.Alex.profileId, staff.CLINICIAN, staff.COORDINATOR],
      );
      await em.query(
        `INSERT INTO care_team_assignments (organization_id, patient_profile_id, member_user_id, member_role, responsibility, assigned_by_user_id, assignment_reason)
         SELECT $1::uuid, $2::uuid, $3::uuid, 'COORDINATOR', 'CARE_COORDINATOR', $3::uuid, 'Seeded care coordinator'
          WHERE NOT EXISTS (SELECT 1 FROM care_team_assignments WHERE patient_profile_id = $2 AND member_user_id = $3 AND ended_at IS NULL)`,
        [org, patients.Alex.profileId, staff.COORDINATOR],
      );
      await em.query(
        `INSERT INTO notifications (user_id, organization_id, kind, title, message, link)
         SELECT $1::uuid, $2::uuid, 'onboarding.activated', 'Account active', 'Your CareNexus account is now active.', '/patient'
          WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE user_id = $1 AND kind = 'onboarding.activated')`,
        [patients.Alex.userId, org],
      );
      return { org, staff, patients };
    });

    // Clinical data only through the real FHIR integration.
    if (app.get(MedplumGateway).enabled) {
      const outbox = app.get(OutboxService);
      while ((await outbox.processDue(50)) > 0) {
        /* create FHIR Patients / CareTeams / Consents */
      }
      const [{ count }] = await ds.query(
        `SELECT count(*)::int AS count FROM care_plan_records WHERE patient_profile_id = $1`,
        [ids.patients.Alex.profileId],
      );
      if (count === 0) {
        const actor: Actor = {
          userId: ids.staff.CLINICIAN,
          memberships: [{ organizationId: ids.org, role: 'CLINICIAN' }],
        };
        const plans = app.get(CarePlansService);
        const plan = await plans.create(actor, {
          patientProfileId: ids.patients.Alex.profileId,
          title: 'Synthetic blood pressure self-management',
          description: 'Synthetic demo plan.',
          periodStart: today(),
        });
        await plans.addGoal(actor, plan.id, {
          description: 'Keep home blood pressure readings in the agreed range',
          priority: 'high',
          targetDate: inDays(90),
        });
        await plans.transition(actor, plan.id, 'ACTIVE');
        await plans.addTask(actor, plan.id, {
          description: 'Record a home blood pressure reading',
          priority: 'routine',
          dueDate: inDays(3),
          owner: 'PATIENT',
        });
        await plans.addTask(actor, plan.id, {
          description: 'Walk for 20 minutes',
          priority: 'routine',
          dueDate: inDays(7),
          owner: 'PATIENT',
        });
        await plans.addTask(actor, plan.id, {
          description: 'Review readings with the patient',
          priority: 'routine',
          dueDate: inDays(14),
          owner: 'CARE_TEAM',
        });
      }
      console.log('Medplum enabled: FHIR resources and a sample care plan were created (synthetic).');
    } else {
      console.log('MEDPLUM_MODE=disabled: no FHIR resources or care plans were created (nothing is simulated).');
    }

    console.log('\nSynthetic development accounts (organization: Synthetic Health Network):');
    for (const s of STAFF) console.log(`  ${s.role.padEnd(11)} ${s.email}`);
    for (const p of PATIENTS)
      console.log(`  PATIENT     ${p.email}  (${p.stage}${p.stage === 'INVITED' ? ' – no account yet' : ''})`);
    console.log(
      process.env.SEED_PASSWORD
        ? '\nPassword: the value of SEED_PASSWORD.'
        : `\nGenerated development password (shown once): ${password}`,
    );
  } finally {
    await app.close();
  }
}

const today = () => new Date().toISOString().slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function upsertOrg(em: EntityManager, o: { name: string; slug: string }): Promise<string> {
  await em.query(`INSERT INTO organizations (name, slug) VALUES ($1, $2) ON CONFLICT (slug) DO NOTHING`, [
    o.name,
    o.slug,
  ]);
  return (await em.query(`SELECT id FROM organizations WHERE slug = $1`, [o.slug]))[0].id;
}

async function upsertUser(
  em: EntityManager,
  email: string,
  name: string,
  hash: string,
  org: string,
  role: Role,
): Promise<string> {
  await em.query(
    `INSERT INTO users (email, full_name, password_hash, status, email_verified_at, terms_version, terms_accepted_at)
     VALUES ($1, $2, $3, 'ACTIVE', now(), 'seed', now()) ON CONFLICT (email) DO NOTHING`,
    [email, name, hash],
  );
  const id = (await em.query(`SELECT id FROM users WHERE email = $1`, [email]))[0].id;
  await em.query(
    `INSERT INTO organization_memberships (user_id, organization_id, role) SELECT $1::uuid, $2::uuid, $3::varchar
      WHERE NOT EXISTS (SELECT 1 FROM organization_memberships WHERE user_id = $1 AND organization_id = $2 AND role = $3 AND status = 'ACTIVE')`,
    [id, org, role],
  );
  return id;
}

async function upsertConsentDoc(
  em: EntityManager,
  org: string,
  d: (typeof DOCS)[number],
  adminId: string,
): Promise<string> {
  await em.query(
    `INSERT INTO consent_documents (organization_id, type, title, required_for_onboarding) VALUES ($1, $2, $3, $4) ON CONFLICT (organization_id, type) DO NOTHING`,
    [org, d.type, d.title, d.required],
  );
  const docId = (
    await em.query(`SELECT id FROM consent_documents WHERE organization_id = $1 AND type = $2`, [org, d.type])
  )[0].id;
  await em.query(
    `INSERT INTO consent_document_versions (document_id, version, status, content, content_hash, policy_version, published_at, published_by_user_id, created_by_user_id)
     SELECT $1::uuid, 1, 'PUBLISHED', $2::text, encode(sha256(convert_to($2::text, 'UTF8')), 'hex'), 'POC-2026.1', now(), $3::uuid, $3::uuid
      WHERE NOT EXISTS (SELECT 1 FROM consent_document_versions WHERE document_id = $1)`,
    [docId, d.content, adminId],
  );
  return (
    await em.query(`SELECT id FROM consent_document_versions WHERE document_id = $1 AND status = 'PUBLISHED'`, [docId])
  )[0].id;
}

/** Creates the patient in the requested onboarding stage with a consistent transition history. */
async function upsertPatient(
  em: EntityManager,
  org: string,
  p: (typeof PATIENTS)[number],
  hash: string,
  coordinatorId: string,
  docs: Record<string, string>,
) {
  const existing = await em.query(
    `SELECT id, user_id FROM patient_profiles WHERE organization_id = $1 AND contact_email = $2`,
    [org, p.email],
  );
  if (existing.length) return { profileId: existing[0].id as string, userId: existing[0].user_id as string };
  const userId =
    p.stage === 'INVITED' ? null : await upsertUser(em, p.email, `${p.given} ${p.family}`, hash, org, 'PATIENT');
  const [profile] = await em.query(
    `INSERT INTO patient_profiles (organization_id, user_id, status, display_name, contact_email, communication_preference) VALUES ($1, $2, $3, $4, $5, 'EMAIL') RETURNING id`,
    [org, userId, p.stage === 'ACTIVE' ? 'ACTIVE' : 'ONBOARDING', `${p.given} ${p.family}`, p.email],
  );
  const pastInfo = PATH.indexOf(p.stage) > PATH.indexOf('INFORMATION_PENDING');
  const draft = pastInfo
    ? {
        givenName: p.given,
        familyName: p.family,
        birthDate: p.birthDate,
        phone: '+15550100' + String(100 + PATH.indexOf(p.stage)),
        preferredLanguage: 'en',
        communicationPreference: 'EMAIL',
      }
    : { givenName: p.given, familyName: p.family };
  const [kase] = await em.query(
    `INSERT INTO onboarding_cases (organization_id, patient_profile_id, status, draft, submitted_at, activated_at, activated_by_user_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [
      org,
      profile.id,
      p.stage,
      JSON.stringify(draft),
      pastInfo ? new Date() : null,
      p.stage === 'ACTIVE' ? new Date() : null,
      p.stage === 'ACTIVE' ? coordinatorId : null,
    ],
  );
  const history: Array<[string | null, string, string]> = [[null, 'INVITED', 'STAFF']];
  const steps: Array<[string, string]> = [
    ['EMAIL_PENDING', 'PATIENT'],
    ['EMAIL_VERIFIED', 'SYSTEM'],
    ['INFORMATION_PENDING', 'SYSTEM'],
    ['IDENTITY_REVIEW_PENDING', 'PATIENT'],
    ['CONSENT_PENDING', 'STAFF'],
    ['READY_FOR_ACTIVATION', 'SYSTEM'],
    ['ACTIVE', 'STAFF'],
  ];
  for (const [to, by] of steps) {
    if (PATH.indexOf(p.stage) < 0 || steps.findIndex(([s]) => s === to) > steps.findIndex(([s]) => s === p.stage))
      break;
    history.push([history[history.length - 1][1], to, by]);
  }
  for (const [from, to, by] of history) {
    await em.query(
      `INSERT INTO onboarding_transitions (case_id, from_status, to_status, actor_user_id, actor_kind, reason) VALUES ($1, $2, $3, $4, $5, 'Seeded (synthetic)')`,
      [kase.id, from, to, by === 'STAFF' ? coordinatorId : by === 'PATIENT' ? userId : null, by],
    );
  }
  if (p.stage === 'INVITED') {
    // The token behind this hash is discarded, so the seeded link is unusable; staff use "Resend" to issue a real one.
    await em.query(
      `INSERT INTO patient_invitations (organization_id, patient_profile_id, email, token_hash, expires_at, invited_by_user_id, delivery_status)
       VALUES ($1, $2, $3, $4, now() + interval '72 hours', $5, 'PENDING')`,
      [org, profile.id, p.email, randomBytes(32).toString('hex'), coordinatorId],
    );
  }
  if (PATH.indexOf(p.stage) >= PATH.indexOf('CONSENT_PENDING')) {
    await em.query(
      `INSERT INTO identity_reviews (case_id, reviewer_user_id, decision, reason) VALUES ($1, $2, 'APPROVED', 'Seeded review (synthetic)')`,
      [kase.id, coordinatorId],
    );
  }
  if (p.stage === 'ACTIVE' && userId) {
    for (const type of ['TREATMENT', 'PRIVACY_NOTICE', 'COMMUNICATIONS']) {
      await em.query(
        `INSERT INTO consent_decisions (organization_id, patient_profile_id, document_id, document_version_id, decision, actor_user_id, capture_method, policy_version)
         SELECT $1::uuid, $2::uuid, v.document_id, v.id, 'ACCEPTED', $3::uuid, 'PORTAL_SELF_SERVICE', v.policy_version FROM consent_document_versions v WHERE v.id = $4`,
        [org, profile.id, userId, docs[type]],
      );
      await em.query(
        `INSERT INTO outbox_events (type, aggregate_type, aggregate_id, organization_id, payload, idempotency_key)
         SELECT 'fhir.consent.sync', 'PatientProfile', $1::uuid, $2::uuid, jsonb_build_object('documentId', document_id::text), 'fhir.consent.sync:' || $1::text || ':' || document_id
           FROM consent_document_versions WHERE id = $3 ON CONFLICT (idempotency_key) DO NOTHING`,
        [profile.id, org, docs[type]],
      );
    }
    await em.query(
      `INSERT INTO fhir_resource_links (organization_id, local_type, local_id, resource_type) VALUES ($1, 'PatientProfile', $2, 'Patient') ON CONFLICT DO NOTHING`,
      [org, profile.id],
    );
    await em.query(
      `INSERT INTO outbox_events (type, aggregate_type, aggregate_id, organization_id, idempotency_key) VALUES ('fhir.patient.ensure', 'PatientProfile', $1::uuid, $2::uuid, 'fhir.patient.ensure:' || $1::text) ON CONFLICT DO NOTHING`,
      [profile.id, org],
    );
    await em.query(
      `INSERT INTO outbox_events (type, aggregate_type, aggregate_id, organization_id, idempotency_key) VALUES ('fhir.careteam.sync', 'PatientProfile', $1::uuid, $2::uuid, 'fhir.careteam.sync:' || $1::text) ON CONFLICT DO NOTHING`,
      [profile.id, org],
    );
  }
  return { profileId: profile.id as string, userId: userId as string };
}

main().catch((e) => {
  console.error('Seed failed:', (e as Error).message);
  process.exit(1);
});
