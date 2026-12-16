/* eslint-disable no-console -- CLI script */
/**
 * Applies every migration, reverts all of them, and applies them again against DATABASE_URL (use a disposable
 * database). Fails if any step errors or if tables remain after a full revert.
 */
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './data-source-options';

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  const ds = new DataSource(buildDataSourceOptions({ DATABASE_URL: url, DATABASE_SSL: process.env.DATABASE_SSL === 'true' }));
  await ds.initialize();
  try {
    const applied = await ds.runMigrations({ transaction: 'each' });
    console.log(`up: ${applied.length} migration(s) applied`);
    let reverted = 0;
    while ((await ds.query(`SELECT count(*)::int AS n FROM schema_migrations`))[0].n > 0) {
      await ds.undoLastMigration({ transaction: 'each' });
      reverted += 1;
    }
    const [{ n }] = await ds.query(`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> 'schema_migrations'`);
    if (n !== 0) throw new Error(`${n} table(s) remain after reverting all migrations`);
    console.log(`down: ${reverted} migration(s) reverted, schema empty`);
    const reapplied = await ds.runMigrations({ transaction: 'each' });
    console.log(`up again: ${reapplied.length} migration(s) applied`);
    if (reapplied.length !== reverted) throw new Error('re-applied migration count differs');
  } finally {
    await ds.destroy();
  }
}

main().catch((e) => {
  console.error('Migration verification failed:', (e as Error).message);
  process.exit(1);
});
