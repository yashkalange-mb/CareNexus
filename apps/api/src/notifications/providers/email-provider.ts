export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSendResult {
  /** Provider message id. Acceptance by the provider is not proof of delivery to the recipient. */
  providerMessageId?: string;
}

/** Classifies failures so callers can decide whether a retry makes sense. */
export class EmailDeliveryError extends Error {
  constructor(
    readonly retryable: boolean,
    readonly classification: string,
  ) {
    super(`Email delivery failed: ${classification}`);
  }
}

export interface EmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<EmailSendResult>;
}

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');
