import connectPgSimple from 'connect-pg-simple';
import session from 'express-session';
import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import type { DataSource } from 'typeorm';
import type { AppConfigService } from '../../config/app-config.service';

export const SESSION_COOKIE_PATH = '/api';

/**
 * Server-managed sessions persisted in PostgreSQL (`user_sessions`). The browser only ever receives an opaque,
 * signed session id in an HttpOnly cookie scoped to the API path.
 */
export function createSessionMiddleware(config: AppConfigService, dataSource: DataSource): RequestHandler {
  const PgStore = connectPgSimple(session);
  // Reuse TypeORM's pg pool so sessions share connection limits and close with the application.
  const pool = (dataSource.driver as unknown as { master: Pool }).master;
  const ttlSeconds = config.get('SESSION_TTL_SECONDS');

  return session({
    name: config.get('SESSION_COOKIE_NAME'),
    secret: config.get('SESSION_SECRET'),
    store: new PgStore({
      pool,
      tableName: 'user_sessions',
      createTableIfMissing: false,
      ttl: ttlSeconds,
      pruneSessionInterval: config.isTest ? false : 900,
    }),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    unset: 'destroy',
    cookie: {
      httpOnly: true,
      secure: config.get('COOKIE_SECURE'),
      sameSite: 'lax',
      path: SESSION_COOKIE_PATH,
      domain: config.get('COOKIE_DOMAIN'),
      maxAge: ttlSeconds * 1000,
    },
  });
}
