export const MAIL_ERROR_CODES = [
  "mail.provider-failed",
  "mail.invalid-recipient",
  "mail.invalid-header",
  "mail.attachments-unsupported",
  "mail.queue-failed",
  "mail.too-large",
  "mail.attachment-not-found",
  "mail.attachment-forbidden",
  "mail.attachment-type",
  "mail.attachment-read-failed",
] as const;

export type MailErrorCode = (typeof MAIL_ERROR_CODES)[number];

export const MAIL_ERROR_MESSAGE_KEYS = {
  "mail.provider-failed": "mail.errors.provider-failed",
  "mail.invalid-recipient": "mail.errors.invalid-recipient",
  "mail.invalid-header": "mail.errors.invalid-header",
  "mail.attachments-unsupported": "mail.errors.attachments-unsupported",
  "mail.queue-failed": "mail.errors.queue-failed",
  "mail.too-large": "mail.errors.too-large",
  "mail.attachment-not-found": "mail.errors.attachment-not-found",
  "mail.attachment-forbidden": "mail.errors.attachment-forbidden",
  "mail.attachment-type": "mail.errors.attachment-type",
  "mail.attachment-read-failed": "mail.errors.attachment-read-failed",
} as const satisfies Record<MailErrorCode, string>;

export class MailPropsError extends Error {
  name = "MailPropsError";
  readonly code = "mail.invalid-props";

  constructor(message: string) {
    super(message);
  }
}

export class MailOptionsError extends Error {
  name = "MailOptionsError";

  constructor(message: string) {
    super(message);
  }
}
