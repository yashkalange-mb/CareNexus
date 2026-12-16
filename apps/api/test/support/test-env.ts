// Environment for API integration tests. Uses a dedicated, disposable database.
Object.assign(process.env, {
  NODE_ENV: 'test',
  LOG_LEVEL: process.env.TEST_LOG_LEVEL ?? 'silent',
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://carenexus:carenexus_dev@localhost:5432/carenexus_test',
  FRONTEND_URL: 'http://localhost:5173',
  SESSION_SECRET: 'test-session-secret-0123456789abcdef0123456789',
  CSRF_SECRET: 'test-csrf-secret-0123456789abcdef0123456789abc',
  TOKEN_HMAC_SECRET: 'test-token-secret-0123456789abcdef0123456789ab',
  EMAIL_PROVIDER: 'preview',
  EMAIL_FROM: 'CareNexus <no-reply@carenexus.test>',
  MEDPLUM_MODE: 'disabled',
  OUTBOX_WORKER_ENABLED: 'false',
  RATE_LIMIT_AUTH_PER_MINUTE: '1000',
});
