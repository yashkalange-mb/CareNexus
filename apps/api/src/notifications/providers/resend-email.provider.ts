import { EmailDeliveryError, EmailMessage, EmailProvider, EmailSendResult } from './email-provider';

export interface ResendSettings {
  apiKey: string;
  from: string;
  /** Overridable for tests; defaults to Resend's public API. */
  baseUrl?: string;
  timeoutMs?: number;
}

const DEFAULT_BASE_URL = 'https://api.resend.com';
const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Maps a Resend API failure to a retry decision. Rate limiting (429) and server errors (5xx) are transient; other 4xx
 * responses (validation, unverified domain, bad API key) will fail the same way again.
 */
export function classifyResendError(err: unknown): EmailDeliveryError {
  const e = err as { status?: number; name?: string };
  if (typeof e.status === 'number') {
    const retryable = e.status === 429 || e.status >= 500;
    if (e.status === 401 || e.status === 403) return new EmailDeliveryError(false, 'auth');
    return new EmailDeliveryError(retryable, `resend_${e.status}`);
  }
  if (e.name === 'TimeoutError' || e.name === 'AbortError') return new EmailDeliveryError(true, 'timeout');
  // fetch rejects with a TypeError on DNS/connection failures.
  if (e.name === 'TypeError') return new EmailDeliveryError(true, 'network');
  return new EmailDeliveryError(false, 'unknown');
}

export class ResendEmailProvider implements EmailProvider {
  readonly name = 'resend';
  private readonly endpoint: string;
  private readonly timeoutMs: number;

  constructor(private readonly settings: ResendSettings) {
    this.endpoint = `${(settings.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '')}/emails`;
    this.timeoutMs = settings.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    let response: Response;
    try {
      response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.settings.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.settings.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      throw classifyResendError(err);
    }

    if (!response.ok) {
      // The error body may echo request details; it is deliberately not logged or attached.
      await response.body?.cancel().catch(() => undefined);
      throw classifyResendError({ status: response.status });
    }

    const body = (await response.json().catch(() => ({}))) as { id?: unknown };
    return { providerMessageId: typeof body.id === 'string' ? body.id : undefined };
  }
}
