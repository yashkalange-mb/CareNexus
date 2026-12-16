/**
 * LIVE Medplum integration tests. They run only when MEDPLUM_CLIENT_ID and MEDPLUM_CLIENT_SECRET are set (e.g. the
 * `medplum-live` CI job) and create clearly synthetic resources in that project. Without credentials the whole
 * suite is skipped and reported as NOT EXECUTED — passing mocks never count as live verification.
 */
import { randomUUID } from 'node:crypto';
import type { PinoLogger } from 'nestjs-pino';
import type { Repository } from 'typeorm';
import type { AppConfigService } from '../src/config/app-config.service';
import type { IntegrationOperation } from '../src/medplum/entities/integration-operation.entity';
import { MedplumHealthProbe } from '../src/medplum/medplum-health.probe';
import { MedplumGateway } from '../src/medplum/medplum.gateway';
import { FhirPatientService } from '../src/medplum/resources/fhir-patient.service';

const hasCredentials = Boolean(process.env.MEDPLUM_CLIENT_ID && process.env.MEDPLUM_CLIENT_SECRET);
const env: Record<string, unknown> = {
  MEDPLUM_MODE: 'enabled',
  MEDPLUM_BASE_URL: process.env.MEDPLUM_BASE_URL || 'http://localhost:8103/',
  MEDPLUM_CLIENT_ID: process.env.MEDPLUM_CLIENT_ID,
  MEDPLUM_CLIENT_SECRET: process.env.MEDPLUM_CLIENT_SECRET,
  MEDPLUM_TIMEOUT_MS: 20000,
};
const config = { get: (k: string) => env[k] } as unknown as AppConfigService;
const logger = { setContext: () => undefined, warn: () => undefined, error: () => undefined } as unknown as PinoLogger;

if (!hasCredentials) {
  // eslint-disable-next-line no-console
  console.warn('[medplum.live-spec] NOT EXECUTED: MEDPLUM_CLIENT_ID / MEDPLUM_CLIENT_SECRET are not configured.');
}

(hasCredentials ? describe : describe.skip)('Medplum live integration (synthetic data)', () => {
  const gateway = new MedplumGateway(
    config,
    { insert: async () => undefined } as unknown as Repository<IntegrationOperation>,
    logger,
  );
  const patients = new FhirPatientService(gateway);
  const localId = randomUUID();

  it('authenticates with client credentials and reports ok', async () => {
    await expect(new MedplumHealthProbe(gateway).check()).resolves.toBe('ok');
  });

  it('creates a synthetic Patient idempotently, reads it back and updates it with If-Match', async () => {
    const d = {
      givenName: 'Synthetic',
      familyName: `CareNexusLive-${localId.slice(0, 8)}`,
      birthDate: '1970-01-01',
      email: `live.${localId.slice(0, 8)}@example.test`,
    };
    const a = await patients.ensurePatient(localId, 'live-test', d);
    const b = await patients.ensurePatient(localId, 'live-test', d);
    expect(b.id).toBe(a.id);
    const read = await patients.read(a.id);
    expect(read.familyName).toBe(d.familyName);
    const updated = await patients.update(a.id, read.versionId, { ...d, phone: '+15550109999' });
    expect(updated.versionId).not.toBe(read.versionId);
    await expect(patients.update(a.id, read.versionId, d)).rejects.toMatchObject({ errorClass: 'conflict' });
  });
});
