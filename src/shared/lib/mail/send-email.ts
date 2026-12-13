import type { z } from "zod";
import { resolveMailConfig } from "@gatojs/env";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { logger } from "@/shared/lib/logger";
import { deliverMessage } from "./deliver";
import type { EmailDefinition } from "./define-email";
import { MailOptionsError, MailPropsError, type MailErrorCode } from "./errors";
import { firstLink } from "./first-link";
import { maskEmail } from "./mask-email";
import { htmlToText, renderEmail } from "./render";
import { getMailTap } from "./tap";
import { hasHeaderBreak, isSingleAddress } from "./validate";

const CONSOLE_LINE = "[MAIL] mail provider is console, email not sent";
const FAILURE_LINE = "[MAIL] Failed to send email";
const AUTO_SUBMITTED_HEADERS = { "Auto-Submitted": "auto-generated" };

type CommonInput = {
  to: string;
  locale?: Locale;
  sensitive?: boolean;
  attachments?: readonly unknown[];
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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

function redactAddress(error: unknown, to: string): string {
  const message = error instanceof Error ? error.message : String(error);
  const localPart = to.slice(0, to.indexOf("@"));
  const pattern = new RegExp(
    `${escapeRegExp(to)}|${escapeRegExp(localPart)}`,
    "gi",
  );
  return message.replace(pattern, (match) =>
    match.toLowerCase() === to.toLowerCase() ? maskEmail(to) : "***",
  );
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
  const tap = getMailTap();
  if (tap !== null) {
    tap.record({
      templateId: message.templateId,
      props: "template" in input ? input.props : null,
      locale,
      to: input.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      delivery: "direct",
      sensitive: isSensitive(
        "template" in input ? input.template : undefined,
        input,
      ),
      organizationId: null,
      replyTo: null,
      error: tap.failWith,
    });
    if (tap.failWith !== null) {
      return failed(tap.failWith);
    }
    return { ok: true, queued: false, id: null };
  }
  // WHY: @/env re-exports the server registry, which loads subscribers that import this file.
  const { env } = await import("@/env");
  const config = resolveMailConfig(env);
  if (config.provider === "console") {
    logConsole(input.to, message, env.TARGET_ENV);
    return { ok: true, queued: false, id: null };
  }
  try {
    const delivered = await deliverMessage(config, {
      from: env.EMAIL_FROM,
      to: input.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      headers: AUTO_SUBMITTED_HEADERS,
    });
    return { ok: true, queued: false, id: delivered.id };
  } catch (error) {
    logger.error(FAILURE_LINE, {
      toMasked: maskEmail(input.to),
      ...(message.templateId === null
        ? {}
        : { templateId: message.templateId }),
      err: redactAddress(error, input.to),
    });
    return failed("mail.provider-failed");
  }
}
