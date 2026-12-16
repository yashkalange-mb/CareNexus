import Joi from 'joi';

export type NodeEnv = 'development' | 'test' | 'production';

/** Validated, typed runtime configuration. Only this module reads `process.env`. */
export interface AppEnv {
  NODE_ENV: NodeEnv;
  PORT: number;
  LOG_LEVEL: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  TRUST_PROXY: boolean;
  BODY_LIMIT: string;
  SWAGGER_ENABLED: boolean;

  DATABASE_URL: string;
  DATABASE_SSL: boolean;

  FRONTEND_URL: string;
  SESSION_SECRET: string;
  SESSION_COOKIE_NAME: string;
  SESSION_TTL_SECONDS: number;
  SESSION_ABSOLUTE_TTL_SECONDS: number;
  COOKIE_SECURE: boolean;
  COOKIE_DOMAIN?: string;
  CSRF_SECRET: string;
  TOKEN_HMAC_SECRET: string;

  EMAIL_PROVIDER: 'resend' | 'smtp' | 'preview';
  EMAIL_FROM: string;
  SMTP_HOST?: string;
  SMTP_PORT: number;
  SMTP_SECURE: boolean;
  SMTP_USER?: string;
  SMTP_PASSWORD?: string;
  RESEND_API_KEY?: string;

  MEDPLUM_MODE: 'enabled' | 'disabled';
  MEDPLUM_BASE_URL: string;
  MEDPLUM_CLIENT_ID?: string;
  MEDPLUM_CLIENT_SECRET?: string;
  MEDPLUM_TIMEOUT_MS: number;

  OUTBOX_POLL_INTERVAL_MS: number;
  OUTBOX_WORKER_ENABLED: boolean;
  RATE_LIMIT_AUTH_PER_MINUTE: number;
}

const secret = Joi.string().min(32);

export const envSchema = Joi.object<AppEnv>({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().default(3000),
  LOG_LEVEL: Joi.string().valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent').default('info'),
  TRUST_PROXY: Joi.boolean().default(false),
  BODY_LIMIT: Joi.string()
    .pattern(/^\d+(kb|mb)$/)
    .default('100kb'),
  SWAGGER_ENABLED: Joi.boolean().default(Joi.ref('$swaggerDefault')),

  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql'] })
    .required(),
  DATABASE_SSL: Joi.boolean().default(false),

  FRONTEND_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .required(),
  SESSION_SECRET: secret.required(),
  SESSION_COOKIE_NAME: Joi.string()
    .pattern(/^[A-Za-z0-9_.-]+$/)
    .default('carenexus.sid'),
  SESSION_TTL_SECONDS: Joi.number().integer().min(60).max(86400).default(1800),
  SESSION_ABSOLUTE_TTL_SECONDS: Joi.number().integer().min(300).max(604800).default(43200),
  COOKIE_SECURE: Joi.boolean().default(false),
  COOKIE_DOMAIN: Joi.string().hostname().optional(),
  CSRF_SECRET: secret.required(),
  TOKEN_HMAC_SECRET: secret.required(),

  EMAIL_PROVIDER: Joi.string().valid('resend', 'smtp', 'preview').default('resend'),
  EMAIL_FROM: Joi.string().required(),
  SMTP_HOST: Joi.string().hostname().when('EMAIL_PROVIDER', { is: 'smtp', then: Joi.required() }),
  SMTP_PORT: Joi.number().port().default(587),
  SMTP_SECURE: Joi.boolean().default(false),
  SMTP_USER: Joi.string().allow('').optional(),
  SMTP_PASSWORD: Joi.string().allow('').optional(),
  RESEND_API_KEY: Joi.when('EMAIL_PROVIDER', {
    is: 'resend',
    then: Joi.string().required(),
    otherwise: Joi.string().allow('').optional(),
  }),

  MEDPLUM_MODE: Joi.string().valid('enabled', 'disabled').required(),
  MEDPLUM_BASE_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .default('http://localhost:8103/'),
  MEDPLUM_CLIENT_ID: Joi.string().when('MEDPLUM_MODE', { is: 'enabled', then: Joi.required() }),
  MEDPLUM_CLIENT_SECRET: Joi.string().when('MEDPLUM_MODE', { is: 'enabled', then: Joi.required() }),
  MEDPLUM_TIMEOUT_MS: Joi.number().integer().min(1000).max(60000).default(10000),

  OUTBOX_POLL_INTERVAL_MS: Joi.number().integer().min(250).default(5000),
  OUTBOX_WORKER_ENABLED: Joi.boolean().default(true),
  RATE_LIMIT_AUTH_PER_MINUTE: Joi.number().integer().min(1).default(10),
});

/** Variables a production deployment must not take from defaults or from `.env.example`. */
const PLACEHOLDER = /change-me|placeholder|example-secret/i;

export function validateEnv(raw: Record<string, unknown>): AppEnv {
  const nodeEnv = raw.NODE_ENV ?? 'development';
  const { error, value } = envSchema.validate(raw, {
    allowUnknown: true,
    abortEarly: false,
    convert: true,
    context: { swaggerDefault: nodeEnv !== 'production' },
  });
  if (error) {
    // Report variable names and rule violations only — never echo values.
    const problems = error.details.map((d) => `${d.path.join('.')}: ${d.type}`);
    throw new Error(`Invalid environment configuration:\n  - ${problems.join('\n  - ')}`);
  }
  if (value.NODE_ENV === 'production') {
    // Production refinements: no development conveniences, no insecure cookies, strong secrets.
    const problems: string[] = [];
    if (value.EMAIL_PROVIDER === 'preview') problems.push('EMAIL_PROVIDER=preview is not allowed in production');
    if (!value.COOKIE_SECURE) problems.push('COOKIE_SECURE must be true in production');
    if (!value.FRONTEND_URL.startsWith('https://')) problems.push('FRONTEND_URL must use https in production');
    if (value.SESSION_SECRET.length < 48) problems.push('SESSION_SECRET must be at least 48 characters in production');
    if (problems.length) throw new Error(`Invalid environment configuration:\n  - ${problems.join('\n  - ')}`);
    const weak = (
      ['SESSION_SECRET', 'CSRF_SECRET', 'TOKEN_HMAC_SECRET', 'MEDPLUM_CLIENT_SECRET', 'RESEND_API_KEY'] as const
    ).filter((k) => typeof value[k] === 'string' && PLACEHOLDER.test(value[k] as string));
    if (weak.length) {
      throw new Error(`Invalid environment configuration:\n  - placeholder values used for: ${weak.join(', ')}`);
    }
  }
  return value;
}
