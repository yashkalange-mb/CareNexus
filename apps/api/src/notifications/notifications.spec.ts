import type { AppConfigService } from '../config/app-config.service';
import { createEmailProvider } from './notifications.module';
import { EmailDeliveryError } from './providers/email-provider';
import { ResendEmailProvider, classifyResendError } from './providers/resend-email.provider';
import { classifySmtpError } from './providers/smtp-email.provider';
import { EmailTemplates } from './templates/email-templates';

describe('email templates', () => {
  it('keep secrets and personal data out of subjects', () => {
    const rendered = [
      EmailTemplates.verificationCode('123456', 10),
      EmailTemplates.passwordReset('https://app.test/reset?token=abc', 30),
      EmailTemplates.invitation('https://app.test/invite#tok', 'Synthetic Health', 72),
      EmailTemplates.passwordChanged(),
      EmailTemplates.accountUpdate('Your care plan was updated', 'https://app.test'),
    ];
    for (const r of rendered) {
      expect(r.subject).not.toMatch(/123456|token|abc|care plan|Synthetic Health/i);
    }
    expect(rendered[0].text).toContain('123456');
  });

  it('escapes HTML in interpolated values', () => {
    expect(EmailTemplates.invitation('https://x.test', '<script>', 1).html).not.toContain('<script>');
  });
});

describe('createEmailProvider', () => {
  const config = (values: Record<string, unknown>, isProduction = false) =>
    ({ get: (k: string) => values[k], isProduction }) as unknown as AppConfigService;

  it('refuses the preview provider in production', () => {
    expect(() => createEmailProvider(config({ EMAIL_PROVIDER: 'preview' }, true))).toThrow(/production/);
  });

  it('builds the preview provider outside production', () => {
    expect(createEmailProvider(config({ EMAIL_PROVIDER: 'preview' })).name).toBe('preview');
  });

  it('builds the Resend provider when configured', () => {
    const provider = createEmailProvider(
      config({ EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_test', EMAIL_FROM: 'a@b.test' }, true),
    );
    expect(provider.name).toBe('resend');
  });
});

describe('classifySmtpError', () => {
  it('treats 4xx and connection errors as retryable and 5xx/auth as permanent', () => {
    expect(classifySmtpError({ responseCode: 421 }).retryable).toBe(true);
    expect(classifySmtpError({ responseCode: 550 }).retryable).toBe(false);
    expect(classifySmtpError({ code: 'ETIMEDOUT' }).retryable).toBe(true);
    expect(classifySmtpError({ code: 'EAUTH' }).retryable).toBe(false);
  });
});

describe('ResendEmailProvider', () => {
  const message = { to: 'pat@example.test', subject: 'Hi', text: 'hello', html: '<p>hello</p>' };
  const provider = new ResendEmailProvider({ apiKey: 're_test', from: 'CareNexus <no-reply@carenexus.test>' });
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });
  afterEach(() => fetchMock.mockRestore());

  it('posts the message to the Resend API and returns its id', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: 'msg_123' }), { status: 200 }));
    await expect(provider.send(message)).resolves.toEqual({ providerMessageId: 'msg_123' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_test');
    expect(JSON.parse(init.body as string)).toEqual({
      from: 'CareNexus <no-reply@carenexus.test>',
      to: ['pat@example.test'],
      subject: 'Hi',
      text: 'hello',
      html: '<p>hello</p>',
    });
  });

  it('throws a classified delivery error for API failures', async () => {
    fetchMock.mockResolvedValue(new Response('{"name":"rate_limit_exceeded"}', { status: 429 }));
    const err = await provider.send(message).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EmailDeliveryError);
    expect(err).toMatchObject({ retryable: true, classification: 'resend_429' });
  });
});

describe('classifyResendError', () => {
  it('retries rate limits, server errors and network failures but not client errors', () => {
    expect(classifyResendError({ status: 429 }).retryable).toBe(true);
    expect(classifyResendError({ status: 503 }).retryable).toBe(true);
    expect(classifyResendError({ status: 422 }).retryable).toBe(false);
    expect(classifyResendError({ status: 403 })).toMatchObject({ retryable: false, classification: 'auth' });
    expect(classifyResendError({ name: 'TimeoutError' }).retryable).toBe(true);
    expect(classifyResendError(new TypeError('fetch failed')).retryable).toBe(true);
  });
});
