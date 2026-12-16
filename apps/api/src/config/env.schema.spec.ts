import { validateEnv } from './env.schema';

const base = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  FRONTEND_URL: 'http://localhost:5173',
  SESSION_SECRET: 'a'.repeat(48),
  CSRF_SECRET: 'b'.repeat(48),
  TOKEN_HMAC_SECRET: 'c'.repeat(48),
  EMAIL_PROVIDER: 'preview',
  EMAIL_FROM: 'CareNexus <no-reply@carenexus.test>',
  MEDPLUM_MODE: 'disabled',
};

const production = {
  ...base,
  NODE_ENV: 'production',
  FRONTEND_URL: 'https://carenexus.example.org',
  EMAIL_PROVIDER: 'smtp',
  SMTP_HOST: 'smtp.example.org',
  COOKIE_SECURE: 'true',
};

describe('validateEnv', () => {
  it('accepts a valid development configuration and applies defaults', () => {
    const env = validateEnv(base);
    expect(env.PORT).toBe(3000);
    expect(env.SWAGGER_ENABLED).toBe(true);
    expect(env.SESSION_COOKIE_NAME).toBe('carenexus.sid');
  });

  it('fails when SESSION_SECRET is missing in production and does not echo secret values', () => {
    const { SESSION_SECRET: _omit, ...rest } = production;
    expect(() => validateEnv(rest)).toThrow(/SESSION_SECRET/);
    try {
      validateEnv(rest);
    } catch (e) {
      expect((e as Error).message).not.toContain('b'.repeat(48));
    }
  });

  it('rejects the development mail preview in production', () => {
    expect(() => validateEnv({ ...production, EMAIL_PROVIDER: 'preview' })).toThrow(/EMAIL_PROVIDER/);
  });

  it('accepts Resend in production and requires its API key', () => {
    const resend = { ...production, EMAIL_PROVIDER: 'resend', SMTP_HOST: undefined };
    expect(() => validateEnv(resend)).toThrow(/RESEND_API_KEY/);
    expect(validateEnv({ ...resend, RESEND_API_KEY: 're_' + 'k'.repeat(30) }).EMAIL_PROVIDER).toBe('resend');
  });

  it('defaults to Resend and tolerates an empty key for other providers', () => {
    const { EMAIL_PROVIDER: _omit, ...rest } = base;
    expect(() => validateEnv(rest)).toThrow(/RESEND_API_KEY/);
    expect(validateEnv({ ...rest, RESEND_API_KEY: 're_test' }).EMAIL_PROVIDER).toBe('resend');
    expect(validateEnv({ ...base, RESEND_API_KEY: '' }).EMAIL_PROVIDER).toBe('preview');
  });

  it('requires secure cookies in production', () => {
    expect(() => validateEnv({ ...production, COOKIE_SECURE: 'false' })).toThrow(/COOKIE_SECURE/);
  });

  it('rejects placeholder secrets in production', () => {
    expect(() => validateEnv({ ...production, SESSION_SECRET: 'change-me-'.repeat(6) })).toThrow(/placeholder/);
  });

  it('disables Swagger by default in production', () => {
    expect(validateEnv(production).SWAGGER_ENABLED).toBe(false);
  });

  it('requires Medplum client credentials when the integration is enabled', () => {
    expect(() => validateEnv({ ...base, MEDPLUM_MODE: 'enabled' })).toThrow(/MEDPLUM_CLIENT_ID/);
  });
});
