import { resolveMailConfig } from "@gatojs/env";
import { logger } from "@/shared/lib/logger";
import { deliverMessage } from "./deliver";
import { maskEmail } from "./mask-email";
import { redactAddress } from "./redact";
import { isValidSenderName, resolveFrom } from "./sender";
import { getMailTap } from "./tap";
import { hasHeaderBreak, isSingleAddress } from "./validate";

const CONSOLE_LINE = "[MAIL] mail provider is console, queued email not sent";
const AUTO_SUBMITTED_HEADERS = { "Auto-Submitted": "auto-generated" };

export type QueuedMailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  templateId?: string;
  replyTo?: string;
  senderName?: string;
};

export type QueuedMailOutcome =
  | { ok: true }
  | { ok: false; code: "mail.invalid-recipient" | "mail.invalid-header" };

function providerStatus(error: unknown): string {
  if (typeof error !== "object" || error === null) {
    return "";
  }
  const { code, responseCode } = error as {
    code?: unknown;
    responseCode?: unknown;
  };
  const parts = [code, responseCode].filter(
    (part) => typeof part === "string" || typeof part === "number",
  );
  return parts.length === 0 ? "" : ` (${parts.join(" ")})`;
}

function providerFailure(error: unknown, to: string): Error {
  return new Error(
    `mail provider failed${providerStatus(error)}: ${redactAddress(error, to)}`,
  );
}

export async function deliverQueuedMail(
  message: QueuedMailMessage,
): Promise<QueuedMailOutcome> {
  if (!isSingleAddress(message.to)) {
    return { ok: false, code: "mail.invalid-recipient" };
  }
  if (message.subject === "" || hasHeaderBreak(message.subject)) {
    return { ok: false, code: "mail.invalid-header" };
  }
  if (message.replyTo !== undefined && !isSingleAddress(message.replyTo)) {
    return { ok: false, code: "mail.invalid-recipient" };
  }
  if (
    message.senderName !== undefined &&
    !isValidSenderName(message.senderName)
  ) {
    return { ok: false, code: "mail.invalid-header" };
  }
  if (getMailTap() !== null) {
    return { ok: true };
  }
  // WHY: @/env re-exports the server registry, which loads the job handlers that import this file.
  const { env } = await import("@/env");
  const config = resolveMailConfig(env);
  if (config.provider === "console") {
    logger.info(CONSOLE_LINE, {
      toMasked: maskEmail(message.to),
      subject: message.subject,
      ...(message.templateId === undefined
        ? {}
        : { templateId: message.templateId }),
    });
    return { ok: true };
  }
  try {
    await deliverMessage(config, {
      from: resolveFrom(env.EMAIL_FROM, message.senderName),
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      headers: AUTO_SUBMITTED_HEADERS,
      ...(message.replyTo === undefined ? {} : { replyTo: message.replyTo }),
    });
  } catch (error) {
    throw providerFailure(error, message.to);
  }
  return { ok: true };
}
