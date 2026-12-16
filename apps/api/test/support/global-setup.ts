import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../../src/database/data-source-options';
import './test-env';

/** Recreates the test schema from migrations once per run, which also verifies that every migration applies cleanly. */
export default async function globalSetup(): Promise<void> {
  const ds = new DataSource(
    buildDataSourceOptions({ DATABASE_URL: process.env.DATABASE_URL as string, DATABASE_SSL: false }),
  );
  await ds.initialize();
  await ds.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await ds.runMigrations({ transaction: 'each' });
  await ds.destroy();
}
