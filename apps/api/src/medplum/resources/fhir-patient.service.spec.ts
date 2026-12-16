/**
 * Uses `@medplum/mock`'s MockClient — an in-memory FHIR test double published by Medplum. These tests verify CareNexus
 * logic (idempotency, versioned updates, error translation); they are NOT a substitute for the live Medplum suite.
 */
import { MockClient } from '@medplum/mock';
import type { PinoLogger } from 'nestjs-pino';
import type { Repository } from 'typeorm';
import type { AppConfigService } from '../../config/app-config.service';
import type { IntegrationOperation } from '../entities/integration-operation.entity';
import { FhirIntegrationError } from '../fhir-errors';
import { MedplumGateway } from '../medplum.gateway';
import { FhirPatientService, PatientDemographics } from './fhir-patient.service';

const logger = { setContext: jest.fn(), warn: jest.fn(), error: jest.fn() } as unknown as PinoLogger;
const config = (mode: 'enabled' | 'disabled') =>
  ({ get: (k: string) => (k === 'MEDPLUM_MODE' ? mode : undefined) }) as unknown as AppConfigService;

const demographics: PatientDemographics = {
  givenName: 'Synthetic',
  familyName: 'Patient-One',
  birthDate: '1980-02-03',
  email: 'synthetic.one@example.test',
  phone: '+15550100001',
};

describe('FhirPatientService (MockClient test double)', () => {
  let insert: jest.Mock;
  let client: MockClient;
  let service: FhirPatientService;

  beforeEach(() => {
    insert = jest.fn();
    client = new MockClient();
    const gateway = new MedplumGateway(
      config('enabled'),
      { insert } as unknown as Repository<IntegrationOperation>,
      logger,
      client,
    );
    service = new FhirPatientService(gateway);
  });

  it('creates a Patient carrying the CareNexus identifier and returns its id and version', async () => {
    const p = await service.ensurePatient('7c6c1f0e-6a59-4b8a-9f0e-000000000001', 'org-1', demographics);
    expect(p.id).toEqual(expect.any(String));
    expect(p.versionId).toEqual(expect.any(String));
    const stored = await client.readResource('Patient', p.id);
    expect(stored.identifier?.[0]).toMatchObject({
      system: 'https://fhir.carenexus.example/sid/patient',
      value: '7c6c1f0e-6a59-4b8a-9f0e-000000000001',
    });
    expect(stored.name?.[0]).toMatchObject({ family: 'Patient-One', given: ['Synthetic'] });
  });

  // MockClient does not index `identifier` for search, so the lookup is stubbed here to exercise CareNexus' logic.
  // Real server behaviour (search + If-None-Exist) is verified by test/medplum.live-spec.ts.
  it('is idempotent: looks up the CareNexus identifier first and reuses an existing Patient', async () => {
    const first = await service.ensurePatient('7c6c1f0e-6a59-4b8a-9f0e-000000000002', 'org-1', demographics);
    const existing = await client.readResource('Patient', first.id);
    const search = jest.spyOn(client, 'searchOne').mockResolvedValueOnce(existing);
    const create = jest.spyOn(client, 'createResourceIfNoneExist');
    const second = await service.ensurePatient('7c6c1f0e-6a59-4b8a-9f0e-000000000002', 'org-1', demographics);
    expect(second.id).toBe(first.id);
    expect(search).toHaveBeenCalledWith(
      'Patient',
      `identifier=${encodeURIComponent('https://fhir.carenexus.example/sid/patient|7c6c1f0e-6a59-4b8a-9f0e-000000000002')}`,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('creates conditionally (If-None-Exist on the same identifier) when no Patient exists', async () => {
    const create = jest.spyOn(client, 'createResourceIfNoneExist');
    await service.ensurePatient('7c6c1f0e-6a59-4b8a-9f0e-000000000004', 'org-1', demographics);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ resourceType: 'Patient' }),
      `identifier=${encodeURIComponent('https://fhir.carenexus.example/sid/patient|7c6c1f0e-6a59-4b8a-9f0e-000000000004')}`,
    );
  });

  it('updates with If-Match and rejects a stale version as a conflict', async () => {
    const created = await service.ensurePatient('7c6c1f0e-6a59-4b8a-9f0e-000000000003', 'org-1', demographics);
    const updated = await service.update(created.id, created.versionId, { ...demographics, phone: '+15550100002' });
    expect(updated.phone).toBe('+15550100002');
    expect(updated.versionId).not.toBe(created.versionId);
    await expect(
      service.update(created.id, created.versionId, { ...demographics, phone: '+15550100003' }),
    ).rejects.toMatchObject({
      errorClass: 'conflict',
    });
    expect((await service.read(created.id)).phone).toBe('+15550100002');
  });

  it('translates not-found and records the failed operation without payload', async () => {
    await expect(service.read('does-not-exist')).rejects.toBeInstanceOf(FhirIntegrationError);
    const failure = insert.mock.calls.map((c) => c[0]).find((r) => r.outcome === 'FAILURE');
    expect(failure).toMatchObject({ system: 'medplum', operation: 'Patient.read', errorClass: 'not_found' });
    expect(Object.keys(failure)).not.toContain('payload');
  });
});

describe('MedplumGateway in integration-disabled mode', () => {
  it('fails with INTEGRATION_DISABLED before any network call', async () => {
    const gateway = new MedplumGateway(
      config('disabled'),
      { insert: jest.fn() } as unknown as Repository<IntegrationOperation>,
      logger,
    );
    const fn = jest.fn();
    await expect(gateway.execute({ operation: 'Patient.read' }, fn)).rejects.toMatchObject({ errorClass: 'disabled' });
    expect(fn).not.toHaveBeenCalled();
    expect(gateway.enabled).toBe(false);
  });
});
