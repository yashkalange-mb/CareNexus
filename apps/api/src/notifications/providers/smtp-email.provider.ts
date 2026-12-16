import nodemailer, { type Transporter } from 'nodemailer';
import { EmailDeliveryError, EmailMessage, EmailProvider, EmailSendResult } from './email-provider';

export interface SmtpSettings {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  password?: string;
  from: string;
}

/** SMTP response codes 4xx are transient per RFC 5321; connection problems are also worth retrying. */
export function classifySmtpError(err: unknown): EmailDeliveryError {
  const e = err as { responseCode?: number; code?: string };
  if (typeof e.responseCode === 'number') {
    return new EmailDeliveryError(e.responseCode >= 400 && e.responseCode < 500, `smtp_${e.responseCode}`);
  }
  const transientCodes = ['ECONNECTION', 'ETIMEDOUT', 'ECONNREFUSED', 'ESOCKET', 'EDNS'];
  if (e.code && transientCodes.includes(e.code)) return new EmailDeliveryError(true, e.code.toLowerCase());
  if (e.code === 'EAUTH') return new EmailDeliveryError(false, 'auth');
  if (e.code === 'EENVELOPE') return new EmailDeliveryError(false, 'envelope');
  return new EmailDeliveryError(false, 'unknown');
}

export class SmtpEmailProvider implements EmailProvider {
  readonly name = 'smtp';
  private readonly transporter: Transporter;

  constructor(private readonly settings: SmtpSettings) {
    this.transporter = nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: settings.secure,
      auth: settings.user ? { user: settings.user, pass: settings.password } : undefined,
      connectionTimeout: 10_000,
      socketTimeout: 15_000,
      logger: false,
      debug: false,
    });
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    try {
      const info = await this.transporter.sendMail({ from: this.settings.from, ...message });
      return { providerMessageId: info.messageId };
    } catch (err) {
      throw classifySmtpError(err);
    }
  }
}
