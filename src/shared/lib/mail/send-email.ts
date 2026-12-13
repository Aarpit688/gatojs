import type { z } from "zod";
import { resolveMailConfig } from "@gatojs/env";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { logger } from "@/shared/lib/logger";
import { deliverMessage } from "./deliver";
import type { EmailDefinition } from "./define-email";
import { MailOptionsError, MailPropsError, type MailErrorCode } from "./errors";
import { firstLink } from "./first-link";
import { maskEmail } from "./mask-email";
import { observeMail } from "./observe";
import { enqueueMail, type EnqueueMailOutcome } from "./queue";
import { currentOrganizationScope } from "@/shared/lib/tenant-scope/organization-scope";
import { redactAddress } from "./redact";
import { htmlToText, renderEmail } from "./render";
import { getMailTap, type CapturedMail } from "./tap";
import { hasHeaderBreak, isSingleAddress } from "./validate";

const CONSOLE_LINE = "[MAIL] mail provider is console, email not sent";
const FAILURE_LINE = "[MAIL] Failed to send email";
const QUEUE_FALLBACK_LINE = "[MAIL] queued delivery refused, sending directly";
const QUEUE_ERROR_LINE = "[MAIL] Failed to queue email";
const AUTO_SUBMITTED_HEADERS = { "Auto-Submitted": "auto-generated" };
const DELIVERY_MODES = ["auto", "queued", "direct"] as const;

export type MailDelivery = (typeof DELIVERY_MODES)[number];

type CommonInput = {
  to: string;
  locale?: Locale;
  sensitive?: boolean;
  attachments?: readonly unknown[];
  delivery?: MailDelivery;
  idempotencyKey?: string;
  tx?: unknown;
  organizationId?: string;
};

export type SendEmailInput<S extends z.ZodType = z.ZodType> = (
  | { template: EmailDefinition<S>; props: z.input<S> }
  | { subject: string; trustedHtml: string; html?: never; text?: string }
) &
  CommonInput;

export type SendEmailResult =
  | { ok: true; queued: false; id: string | null }
  | { ok: true; queued: true; id: null }
  | { ok: false; code: MailErrorCode };

type ComposedMessage = {
  subject: string;
  html: string;
  text: string;
  templateId: string | null;
};

export function isSensitive(
  template: { sensitive?: boolean } | undefined,
  input: { sensitive?: boolean },
): boolean {
  return template?.sensitive === true || input.sensitive === true;
}

function failed(code: MailErrorCode): SendEmailResult {
  return { ok: false, code };
}

function assertKnownLocale(locale: Locale): void {
  if (!locales.includes(locale)) {
    throw new MailOptionsError(`Unknown mail locale "${String(locale)}"`);
  }
}

function describeIssues(issues: readonly z.core.$ZodIssue[]): string {
  return issues
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.code}`)
    .join("; ");
}

async function composeFromTemplate<S extends z.ZodType>(
  template: EmailDefinition<S>,
  rawProps: z.input<S>,
  locale: Locale,
): Promise<ComposedMessage> {
  const parsed = template.props.safeParse(rawProps);
  if (!parsed.success) {
    throw new MailPropsError(
      `Invalid props for email ${template.id}: ${describeIssues(parsed.error.issues)}`,
    );
  }
  const context = { locale, props: parsed.data as z.output<S> };
  const rendered = await renderEmail(template.render(context));
  return {
    subject: template.subject(context),
    html: rendered.html,
    text: template.text?.(context) ?? rendered.text,
    templateId: template.id,
  };
}

async function composeRaw(input: {
  subject: string;
  trustedHtml: string;
  text?: string;
}): Promise<ComposedMessage> {
  return {
    subject: input.subject,
    html: input.trustedHtml,
    text: input.text ?? (await htmlToText(input.trustedHtml)),
    templateId: null,
  };
}

function compose(
  input: SendEmailInput,
  locale: Locale,
): Promise<ComposedMessage> {
  if ("template" in input) {
    return composeFromTemplate(input.template, input.props, locale);
  }
  return composeRaw(input);
}

function logConsole(
  to: string,
  message: ComposedMessage,
  targetEnv: string,
): void {
  logger.info(CONSOLE_LINE, {
    toMasked: maskEmail(to),
    subject: message.subject,
    ...(message.templateId === null ? {} : { templateId: message.templateId }),
    ...(targetEnv === "local" ? linkField(message.html) : {}),
  });
}

function linkField(html: string): { firstLink?: string } {
  const link = firstLink(html);
  return link === null ? {} : { firstLink: link };
}

type DecidedMail = Omit<CapturedMail, "delivery" | "error">;

function assertDeliveryOptions(
  input: SendEmailInput,
  sensitive: boolean,
): void {
  if (
    input.delivery !== undefined &&
    !DELIVERY_MODES.includes(input.delivery)
  ) {
    throw new MailOptionsError(
      `Unknown mail delivery "${String(input.delivery)}"`,
    );
  }
  if (
    input.organizationId !== undefined &&
    (typeof input.organizationId !== "string" || input.organizationId === "")
  ) {
    throw new MailOptionsError("organizationId must be a non-empty string");
  }
  const scopedOrganization = currentOrganizationScope();
  if (
    scopedOrganization !== undefined &&
    input.organizationId !== undefined &&
    input.organizationId !== scopedOrganization
  ) {
    throw new MailOptionsError(
      "organizationId differs from the active organization scope",
    );
  }
  if (sensitive && input.delivery === "queued") {
    throw new MailOptionsError("Sensitive mail is never queued");
  }
}

function queueFailureCode(outcome: EnqueueMailOutcome): MailErrorCode {
  return !outcome.queued && outcome.reason === "too-large"
    ? "mail.too-large"
    : "mail.queue-failed";
}

function warnsOnFallback(outcome: EnqueueMailOutcome): boolean {
  return (
    !outcome.queued &&
    (outcome.reason === "unknown-job" || outcome.reason === "refused")
  );
}

async function tryEnqueue(
  mail: DecidedMail,
  input: SendEmailInput,
): Promise<EnqueueMailOutcome | null> {
  try {
    return await enqueueMail(
      {
        to: mail.to,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        templateId: mail.templateId,
      },
      {
        organizationId: mail.organizationId,
        idempotencyKey: input.idempotencyKey,
        tx: input.tx,
      },
    );
  } catch (error) {
    logger.error(QUEUE_ERROR_LINE, {
      toMasked: maskEmail(mail.to),
      ...(mail.templateId === null ? {} : { templateId: mail.templateId }),
      err: error instanceof Error ? error.name : "unknown",
    });
    return null;
  }
}

function queuedResult(
  mail: DecidedMail,
  error: MailErrorCode | null,
): SendEmailResult {
  observeMail({ ...mail, delivery: "queued", error });
  return error === null ? { ok: true, queued: true, id: null } : failed(error);
}

async function deliverDirectly(mail: DecidedMail): Promise<SendEmailResult> {
  // WHY: @/env re-exports the server registry, which loads subscribers that import this file.
  const { env } = await import("@/env");
  const config = resolveMailConfig(env);
  const delivery =
    config.provider === "console" && config.explicit ? "console" : "direct";
  const tap = getMailTap();
  if (tap !== null) {
    observeMail({ ...mail, delivery, error: tap.failWith });
    return tap.failWith === null
      ? { ok: true, queued: false, id: null }
      : failed(tap.failWith);
  }
  if (config.provider === "console") {
    logConsole(mail.to, mail, env.TARGET_ENV);
    observeMail({ ...mail, delivery, error: null });
    return { ok: true, queued: false, id: null };
  }
  try {
    const delivered = await deliverMessage(config, {
      from: env.EMAIL_FROM,
      to: mail.to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      headers: AUTO_SUBMITTED_HEADERS,
    });
    observeMail({ ...mail, delivery, error: null });
    return { ok: true, queued: false, id: delivered.id };
  } catch (error) {
    logger.error(FAILURE_LINE, {
      toMasked: maskEmail(mail.to),
      ...(mail.templateId === null ? {} : { templateId: mail.templateId }),
      err: redactAddress(error, mail.to),
    });
    observeMail({ ...mail, delivery, error: "mail.provider-failed" });
    return failed("mail.provider-failed");
  }
}

export async function sendEmail<S extends z.ZodType>(
  input: SendEmailInput<S>,
): Promise<SendEmailResult> {
  const locale = input.locale ?? defaultLocale;
  assertKnownLocale(locale);
  if ("html" in input) {
    throw new MailOptionsError(
      'Raw mail takes "trustedHtml"; the "html" field was renamed',
    );
  }
  const sensitive = isSensitive(
    "template" in input ? input.template : undefined,
    input,
  );
  assertDeliveryOptions(input as SendEmailInput, sensitive);
  if (!isSingleAddress(input.to)) {
    return failed("mail.invalid-recipient");
  }
  if (input.attachments !== undefined && input.attachments.length > 0) {
    return failed("mail.attachments-unsupported");
  }
  const message = await compose(input as SendEmailInput, locale);
  if (message.subject === "" || hasHeaderBreak(message.subject)) {
    return failed("mail.invalid-header");
  }
  const mail: DecidedMail = {
    templateId: message.templateId,
    props: "template" in input ? input.props : null,
    locale,
    to: input.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
    sensitive,
    organizationId: input.organizationId ?? null,
    replyTo: null,
  };
  const delivery = input.delivery ?? "auto";
  if (sensitive || delivery === "direct") {
    return deliverDirectly(mail);
  }
  const outcome = await tryEnqueue(mail, input as SendEmailInput);
  if (outcome === null) {
    return queuedResult(mail, "mail.queue-failed");
  }
  if (outcome.queued) {
    return queuedResult(mail, null);
  }
  if (delivery === "queued") {
    return queuedResult(mail, queueFailureCode(outcome));
  }
  if (warnsOnFallback(outcome)) {
    logger.warn(QUEUE_FALLBACK_LINE, {
      ...(mail.templateId === null ? {} : { templateId: mail.templateId }),
      reason: outcome.reason,
    });
  }
  return deliverDirectly(mail);
}
