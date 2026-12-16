import type { MedplumClient } from '@medplum/core';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { MEDPLUM_CLIENT_OVERRIDE } from '../../src/medplum/medplum.gateway';

/**
 * Builds the real application. Pass `medplum` (e.g. `new MockClient()` from @medplum/mock) to exercise FHIR-backed
 * flows against Medplum's in-memory TEST DOUBLE; without it the app runs in integration-disabled mode.
 */
export async function createTestApp(options: { medplum?: MedplumClient } = {}): Promise<NestExpressApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (options.medplum) builder = builder.overrideProvider(MEDPLUM_CLIENT_OVERRIDE).useValue(options.medplum);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false });
  configureApp(app);
  await app.init();
  return app;
}
