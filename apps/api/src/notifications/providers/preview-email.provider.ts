import { randomUUID } from 'node:crypto';
import { EmailMessage, EmailProvider, EmailSendResult } from './email-provider';

export interface PreviewEmail extends EmailMessage {
  id: string;
  sentAt: string;
}

/**
 * DEVELOPMENT/TEST ONLY. Keeps the most recent emails in memory so developers and automated tests can complete
 * verification flows without an SMTP server. Configuration validation refuses this provider when NODE_ENV=production,
 * and the module factory double-checks before constructing it.
 */
export class PreviewEmailProvider implements EmailProvider {
  readonly name = 'preview';
  private readonly messages: PreviewEmail[] = [];

  constructor(private readonly capacity = 100) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const stored = { ...message, id: randomUUID(), sentAt: new Date().toISOString() };
    this.messages.unshift(stored);
    this.messages.length = Math.min(this.messages.length, this.capacity);
    return { providerMessageId: stored.id };
  }

  list(): PreviewEmail[] {
    return [...this.messages];
  }

  /** Most recent message sent to `to`, optionally filtered by a subject fragment. */
  latestFor(to: string, subjectIncludes?: string): PreviewEmail | undefined {
    return this.messages.find((m) => m.to === to && (!subjectIncludes || m.subject.includes(subjectIncludes)));
  }
}
