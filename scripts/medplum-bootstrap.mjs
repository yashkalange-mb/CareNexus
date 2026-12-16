#!/usr/bin/env node
/**
 * Bootstraps the LOCAL Medplum server (docker-compose.medplum.yml) for CareNexus. Idempotent.
 *
 *   npm run medplum:bootstrap                          # prints the MEDPLUM_* settings
 *   npm run medplum:bootstrap -- --env-file apps/api/.env   # writes them into that file
 *
 * It creates (or reuses):
 *   - a Medplum user + project "CareNexus (local)" whose admin can log in to the Medplum UI (http://localhost:3100)
 *   - an AccessPolicy limited to the FHIR resources CareNexus uses
 *   - a ClientApplication "CareNexus API" (client credentials) bound to that policy
 *
 * Environment:
 *   MEDPLUM_BASE_URL         default http://localhost:8103/
 *   MEDPLUM_ADMIN_EMAIL      default medplum-admin@carenexus.test (separate from the CareNexus app's admin login)
 *   MEDPLUM_ADMIN_PASSWORD   project admin password; if unset, a random one is generated and printed once
 *
 * Development only: refuses to talk to anything other than a localhost Medplum.
 */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ClientStorage, MedplumClient, MemoryStorage, createReference, normalizeErrorString } from '@medplum/core';

const BASE_URL = process.env.MEDPLUM_BASE_URL || 'http://localhost:8103/';
const ADMIN_EMAIL = process.env.MEDPLUM_ADMIN_EMAIL || 'medplum-admin@carenexus.test';
const PROJECT_NAME = 'CareNexus (local)';
const CLIENT_NAME = 'CareNexus API';
const POLICY_NAME = 'CareNexus API';

const WRITABLE = ['Patient', 'Practitioner', 'CareTeam', 'CarePlan', 'Goal', 'Task', 'Consent'];
const READ_ONLY = ['Organization']; // readiness probe only
const POLICY_RESOURCES = [
  ...WRITABLE.map((resourceType) => ({
    resourceType,
    interaction: ['create', 'read', 'vread', 'update', 'search', 'history'],
  })),
  ...READ_ONLY.map((resourceType) => ({ resourceType, interaction: ['read', 'search'] })),
];

const envFileIdx = process.argv.indexOf('--env-file');
const envFile = envFileIdx > -1 ? process.argv[envFileIdx + 1] : undefined;
if (envFileIdx > -1 && !envFile) fail('--env-file requires a path');

const host = new URL(BASE_URL).hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
  fail(`MEDPLUM_BASE_URL must point at a local Medplum (got ${host}). This script is for local development only.`);
}

function fail(message) {
  console.error(`medplum-bootstrap: ${message}`);
  process.exit(1);
}

function newClient(options = {}) {
  return new MedplumClient({ baseUrl: BASE_URL, storage: new ClientStorage(new MemoryStorage()), ...options });
}

/**
 * The SDK's PKCE helper needs `window.crypto` and falls back to the `plain` method in Node, so generate an S256 pair
 * here. `processCode` reads the verifier back from the client's storage.
 */
function startPkce(storage) {
  const codeVerifier = randomBytes(32).toString('base64url');
  storage.setString('codeVerifier', codeVerifier);
  return { codeChallengeMethod: 'S256', codeChallenge: createHash('sha256').update(codeVerifier).digest('base64url') };
}

function readEnv(file) {
  if (!file || !existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split('\n')
      .map((l) => /^([A-Z0-9_]+)=(.*)$/.exec(l.trim()))
      .filter(Boolean)
      .map((m) => [m[1], m[2].trim().replace(/^["']|["']$/g, '')]),
  );
}

/** Replaces `KEY=...` (or a commented-out `# KEY=...`) in place, otherwise appends it. */
function writeEnv(file, values) {
  let text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  for (const [key, value] of Object.entries(values)) {
    const re = new RegExp(`^#?\\s*${key}=.*$`, 'm');
    text = re.test(text) ? text.replace(re, `${key}=${value}`) : `${text.replace(/\n?$/, '\n')}${key}=${value}\n`;
  }
  writeFileSync(file, text, { mode: 0o600 });
}

async function credentialsWork(clientId, clientSecret) {
  try {
    const client = newClient({ clientId, clientSecret });
    await client.startClientLogin(clientId, clientSecret);
    await client.search('Organization', { _count: '1', _elements: 'id' });
    return true;
  } catch {
    return false;
  }
}

async function waitForServer() {
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(new URL('healthcheck', BASE_URL));
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  fail(`Medplum is not reachable at ${BASE_URL}. Start it with: docker compose -f docker-compose.medplum.yml up -d`);
}

/** Signs in as the CareNexus project admin, creating the user and project on first run. */
async function signInAsProjectAdmin(medplum, storage) {
  const generated = !process.env.MEDPLUM_ADMIN_PASSWORD;
  const password = process.env.MEDPLUM_ADMIN_PASSWORD || `${randomBytes(15).toString('base64url')}-Aa1`;

  let login;
  try {
    login = await medplum.startLogin({ email: ADMIN_EMAIL, password, scope: 'openid', ...startPkce(storage) });
  } catch (err) {
    const msg = normalizeErrorString(err);
    if (!/user not found/i.test(msg)) {
      if (/email or password/i.test(msg)) {
        fail(`${ADMIN_EMAIL} already exists in Medplum. Set MEDPLUM_ADMIN_PASSWORD to its password and re-run.`);
      }
      throw err;
    }
    try {
      login = await medplum.post('auth/newuser', {
        firstName: 'CareNexus',
        lastName: 'Admin',
        email: ADMIN_EMAIL,
        password,
        recaptchaToken: '',
        remember: false,
        ...startPkce(storage),
      });
    } catch (err2) {
      if (/already registered/i.test(normalizeErrorString(err2))) {
        fail(`${ADMIN_EMAIL} already exists in Medplum. Set MEDPLUM_ADMIN_PASSWORD to its password and re-run.`);
      }
      throw err2;
    }
    if (generated) {
      console.log(`Created Medplum admin ${ADMIN_EMAIL}. Generated password (shown once): ${password}`);
    }
  }

  let code = login.code;
  if (!code && login.memberships?.length) {
    const membership =
      login.memberships.find((m) => m.project?.display === PROJECT_NAME) ?? login.memberships[0];
    code = (await medplum.post('auth/profile', { login: login.login, profile: membership.id })).code;
  }
  if (!code) {
    code = (await medplum.startNewProject({ login: login.login, projectName: PROJECT_NAME })).code;
  }
  // No browser here, so there is no origin to use as redirect_uri.
  await medplum.processCode(code, { redirectUri: '' });
}

async function ensureAccessPolicy(medplum) {
  const existing = await medplum.searchOne('AccessPolicy', { name: POLICY_NAME });
  if (existing) {
    return medplum.updateResource({ ...existing, resource: POLICY_RESOURCES });
  }
  return medplum.createResource({ resourceType: 'AccessPolicy', name: POLICY_NAME, resource: POLICY_RESOURCES });
}

async function ensureClient(medplum, projectId, policy) {
  let client = await medplum.searchOne('ClientApplication', { name: CLIENT_NAME });
  if (!client) {
    client = await medplum.post(`admin/projects/${projectId}/client`, {
      name: CLIENT_NAME,
      description: 'Server-side client credentials for the CareNexus API (local development).',
      accessPolicy: createReference(policy),
    });
  }

  // Make sure the client's project membership is bound to the policy (also fixes clients created without one).
  const membership = await medplum.searchOne(
    'ProjectMembership',
    { profile: `ClientApplication/${client.id}` },
    { cache: 'no-cache' },
  );
  if (!membership) fail('ClientApplication has no project membership');
  if (membership.accessPolicy?.reference !== `AccessPolicy/${policy.id}`) {
    await medplum.post(`admin/projects/${projectId}/members/${membership.id}`, {
      ...membership,
      accessPolicy: createReference(policy),
    });
  }

  // `secret` is only returned to project admins.
  return medplum.readResource('ClientApplication', client.id, { cache: 'no-cache' });
}

async function main() {
  await waitForServer();

  const current = readEnv(envFile);
  if (
    current.MEDPLUM_MODE === 'enabled' &&
    current.MEDPLUM_BASE_URL === BASE_URL &&
    current.MEDPLUM_CLIENT_ID &&
    current.MEDPLUM_CLIENT_SECRET &&
    (await credentialsWork(current.MEDPLUM_CLIENT_ID, current.MEDPLUM_CLIENT_SECRET))
  ) {
    console.log(`${envFile} already has working credentials for ${BASE_URL}. Nothing to do.`);
    return;
  }

  const storage = new ClientStorage(new MemoryStorage());
  const medplum = new MedplumClient({ baseUrl: BASE_URL, storage });
  await signInAsProjectAdmin(medplum, storage);
  const project = medplum.getProject();
  if (!project?.id) fail('Signed in but no Medplum project is active');
  console.log(`Using Medplum project "${project.name}" (${project.id})`);

  const policy = await ensureAccessPolicy(medplum);
  const client = await ensureClient(medplum, project.id, policy);
  if (!client.secret) fail('Could not read the ClientApplication secret');

  if (!(await credentialsWork(client.id, client.secret))) {
    fail('The ClientApplication was created but its credentials do not work; check the Medplum server logs.');
  }

  const values = {
    MEDPLUM_MODE: 'enabled',
    MEDPLUM_BASE_URL: BASE_URL,
    MEDPLUM_CLIENT_ID: client.id,
    MEDPLUM_CLIENT_SECRET: client.secret,
  };
  if (envFile) {
    writeEnv(envFile, values);
    console.log(`Wrote MEDPLUM_MODE, MEDPLUM_BASE_URL, MEDPLUM_CLIENT_ID and MEDPLUM_CLIENT_SECRET to ${envFile}.`);
  } else {
    console.log('\nAdd these to apps/api/.env (or re-run with --env-file apps/api/.env):\n');
    for (const [k, v] of Object.entries(values)) console.log(`${k}=${v}`);
  }
}

main().catch((err) => fail(normalizeErrorString(err)));
