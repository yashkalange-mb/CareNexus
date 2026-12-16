import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import { SnakeNamingStrategy } from './snake-naming.strategy';

export interface DatabaseEnv {
  DATABASE_URL: string;
  DATABASE_SSL: boolean;
}

/**
 * Shared by the Nest application and the TypeORM CLI so both always see the same entities and migrations.
 * Schema changes happen only through reviewed migrations: `synchronize` is always false.
 */
export function buildDataSourceOptions(env: DatabaseEnv): DataSourceOptions {
  return {
    type: 'postgres',
    url: env.DATABASE_URL,
    ssl: env.DATABASE_SSL ? { rejectUnauthorized: true } : false,
    entities: [join(__dirname, '..', '**', '*.entity.{ts,js}')],
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
    migrationsTableName: 'schema_migrations',
    namingStrategy: new SnakeNamingStrategy(),
    synchronize: false,
    migrationsRun: false,
    // TypeORM logging is fully disabled: even its error logs print query parameters, which can contain PHI or
    // secrets. Errors still propagate to callers and are logged (class + stack only) by the exception filter.
    logging: false,
    extra: { max: 10, connectionTimeoutMillis: 5000 },
  };
}
