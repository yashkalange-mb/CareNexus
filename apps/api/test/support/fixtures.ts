import type { NestExpressApplication } from '@nestjs/platform-express';
import { createHash, randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { Role } from '../../src/authorization/roles';
import { PasswordHasher } from '../../src/identity/crypto/password-hasher.service';
import { EMAIL_PROVIDER } from '../../src/notifications/providers/email-provider';
import { PreviewEmailProvider } from '../../src/notifications/providers/preview-email.provider';
import { TestClient } from './client';

export const TEST_PASSWORD = 'Synthetic-pass-2026';

/** Unique, obviously synthetic email for each test. */
export const syntheticEmail = (label = 'user') => `${label.toLowerCase()}.${randomUUID().slice(0, 8)}@example.test`;

export class Fixtures {
  private hash?: string;

  constructor(private readonly app: NestExpressApplication) {}

  get db(): DataSource {
    return this.app.get(DataSource);
  }

  get mailbox(): PreviewEmailProvider {
    return this.app.get(EMAIL_PROVIDER) as PreviewEmailProvider;
  }

  latestOtp(email: string): string {
    const msg = this.mailbox.latestFor(email, 'verification code');
    const code = msg?.text.match(/\b(\d{6})\b/)?.[1];
    if (!code) throw new Error('no OTP email');
    return code;
  }

  latestResetToken(email: string): string {
    const msg = this.mailbox.latestFor(email, 'Reset your');
    const token = msg?.text.match(/#token=([A-Za-z0-9_-]+)/)?.[1];
    if (!token) throw new Error('no reset email');
    return token;
  }

  async organization(label = 'Org'): Promise<string> {
    const [row] = await this.db.query(`INSERT INTO organizations (name, slug) VALUES ($1, $2) RETURNING id`, [
      `Synthetic ${label}`,
      `${label.toLowerCase()}-${randomUUID().slice(0, 8)}`,
    ]);
    return row.id;
  }

  /** Creates an ACTIVE, verified user directly in the database with the given memberships. */
  async user(memberships: Array<{ organizationId: string; role: Role }> = [], label = 'user') {
    this.hash ??= await this.app.get(PasswordHasher).hash(TEST_PASSWORD);
    const email = syntheticEmail(label);
    const [row] = await this.db.query(
      `INSERT INTO users (email, full_name, password_hash, status, email_verified_at)
       VALUES ($1, $2, $3, 'ACTIVE', now()) RETURNING id`,
      [email, `Synthetic ${label}`, this.hash],
    );
    for (const m of memberships) {
      await this.db.query(`INSERT INTO organization_memberships (user_id, organization_id, role) VALUES ($1, $2, $3)`, [
        row.id,
        m.organizationId,
        m.role,
      ]);
    }
    return { id: row.id as string, email, password: TEST_PASSWORD };
  }

  latestInvitationToken(email: string): string {
    const msg = this.mailbox.latestFor(email, 'invited');
    const token = msg?.text.match(/#token=([A-Za-z0-9_-]+)/)?.[1];
    if (!token) throw new Error('no invitation email');
    return token;
  }

  /** Creates a consent document with a published version 1 (synthetic content). Returns ids. */
  async consentDocument(organizationId: string, type: string, required = true, title = `Synthetic ${type} consent`) {
    const content = `Synthetic ${type} consent text for testing. Version 1.`;
    const [doc] = await this.db.query(
      `INSERT INTO consent_documents (organization_id, type, title, required_for_onboarding) VALUES ($1, $2, $3, $4) RETURNING id`,
      [organizationId, type, title, required],
    );
    const [version] = await this.db.query(
      `INSERT INTO consent_document_versions (document_id, version, status, content, content_hash, policy_version, published_at)
       VALUES ($1, 1, 'PUBLISHED', $2, $3, 'POC-2026.1', now()) RETURNING id`,
      [doc.id, content, createHash('sha256').update(content).digest('hex')],
    );
    return { documentId: doc.id as string, versionId: version.id as string };
  }

  /**
   * Runs the complete onboarding workflow through the public API (invite → accept → verify → information → review →
   * consent → activation) and returns a signed-in patient client plus identifiers.
   */
  async onboardedPatient(organizationId: string, staff: TestClient, opts: { activate?: boolean; label?: string } = {}) {
    const email = syntheticEmail(opts.label ?? 'patient');
    const invite = await staff
      .post('/invitations', { organizationId, givenName: 'Synthetic', familyName: opts.label ?? 'Patient', email })
      .expect(201);
    const client = new TestClient(this.app);
    await client
      .post('/invitations/accept', {
        token: this.latestInvitationToken(email),
        password: TEST_PASSWORD,
        acceptTerms: true,
      })
      .expect(200);
    await client.post('/auth/verify-email', { email, code: this.latestOtp(email) }).expect(200);
    await client.login(email, TEST_PASSWORD).expect(200);
    await client
      .patch(`/onboarding/me`, {
        givenName: 'Synthetic',
        familyName: opts.label ?? 'Patient',
        birthDate: '1985-04-12',
        phone: '+15550100123',
        preferredLanguage: 'en',
        communicationPreference: 'EMAIL',
      })
      .expect(200);
    await client.post('/onboarding/me/submit').expect(200);
    const caseId = invite.body.caseId as string;
    await staff.post(`/onboarding/${caseId}/approve-review`, {}).expect(200);
    const docs = await client.get(`/consent-documents?organizationId=${organizationId}`).expect(200);
    for (const d of docs.body)
      if (d.requiredForOnboarding)
        await client.post('/consent-decisions', { documentVersionId: d.versionId, decision: 'ACCEPTED' }).expect(201);
    if (opts.activate !== false) await staff.post(`/onboarding/${caseId}/activate`).expect(200);
    const [user] = await this.db.query(`SELECT id FROM users WHERE email = $1`, [email]);
    return {
      client,
      email,
      password: TEST_PASSWORD,
      userId: user.id as string,
      patientProfileId: invite.body.patientProfileId as string,
      caseId,
    };
  }

  /** A logged-in client for a new user with the given role. */
  async loggedIn(organizationId: string, role: Role, label: string = role.toLowerCase()) {
    const user = await this.user([{ organizationId, role }], label);
    const client = new TestClient(this.app);
    const res = await client.login(user.email, user.password);
    if (res.status !== 200) throw new Error(`login failed: ${res.status}`);
    return { ...user, client };
  }
}
