import type { Locale } from "@/i18n/config";
import type { MailErrorCode } from "./errors";

export type CapturedMail = {
  templateId: string | null;
  props: unknown;
  locale: Locale;
  to: string;
  subject: string;
  html: string;
  text: string;
  delivery: "direct" | "queued" | "console";
  sensitive: boolean;
  organizationId: string | null;
  replyTo: string | null;
  error: MailErrorCode | null;
  attachments?: { filename: string; contentType: string }[];
};

export type MailTap = {
  record(entry: CapturedMail): void;
  failWith: MailErrorCode | null;
};

let activeTap: MailTap | null = null;

export function setMailTap(tap: MailTap | null): void {
  activeTap = tap;
}

export function getMailTap(): MailTap | null {
  return activeTap;
}
