import type { z } from "zod";
import { resolveMailConfig } from "@gatojs/env";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { project } from "@/shared/config/project";
import { logger } from "@/shared/lib/logger";
import { gatoBrandingOf } from "@/shared/lib/modules/gato-config";
import { deliverMessage } from "./deliver";
import { pickMessages, type EmailDefinition } from "./define-email";
import { MailOptionsError, MailPropsError, type MailErrorCode } from "./errors";
import { firstLink } from "./first-link";
import { maskEmail } from "./mask-email";
import { resolveLayoutContext, type MailLayoutContext } from "./layout-context";
import { observeMail } from "./observe";
import { resolveTemplate } from "./override";
import { enqueueMail, type EnqueueMailOutcome } from "./queue";
import { currentOrganizationScope } from "@/shared/lib/tenant-scope/organization-scope";
import { redactAddress } from "./redact";
import { htmlToText, renderEmail } from "./render";
import { isValidSenderName, resolveFrom } from "./sender";
import { getMailTap, type CapturedMail } from "./tap";
import { hasHeaderBreak, isSingleAddress } from "./validate";

const CONSOLE_LINE = "[MAIL] mail provider is console, email not sent";
const FAILURE_LINE = "[MAIL] Failed to send email";
const QUEUE_FALLBACK_LINE = "[MAIL] queued delivery refused, sending directly";
const QUEUE_ERROR_LINE = "[MAIL] Failed to queue email";
const ORGANIZATION_MISSING_LINE =
  "[MAIL] organization not found, sending without organization branding";
const ORGANIZATION_ERROR_LINE =
  "[MAIL] Failed to load the organization name, sending without it";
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
  replyTo?: string;
  senderName?: string;
};

export type SendEmailInput<S extends z.ZodType = z.ZodType> = (
  | { template: EmailDefinition<S, unknown>; props: z.input<S> }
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

async function loadOrganizationNameOrNull(
  organizationId: string,
): Promise<string | null> {
  try {
    const { loadOrganizationName } = await import("./organization-branding");
    const name = await loadOrganizationName(organizationId);
    if (name === null) {
      logger.warn(ORGANIZATION_MISSING_LINE, { organizationId });
    }
    return name;
  } catch (error) {
    logger.error(ORGANIZATION_ERROR_LINE, {
      organizationId,
      err: error instanceof Error ? error.name : "unknown",
    });
    return null;
  }
}

async function loadLayoutContext(
  locale: Locale,
  organizationName: string | null,
): Promise<MailLayoutContext> {
  // WHY: @/env and the server registry load subscribers that import this file.
  const [{ env }, { gatoConfig }] = await Promise.all([
    import("@/env"),
    import("@/server-registry.generated"),
  ]);
  return resolveLayoutContext({
    locale,
    organizationName,
    branding: gatoBrandingOf(gatoConfig),
    appUrl: env.APP_URL,
    projectName: project.name,
  });
}

async function composeFromTemplate<S extends z.ZodType>(
  original: EmailDefinition<S, unknown>,
  template: EmailDefinition<S, unknown>,
  rawProps: z.input<S>,
  locale: Locale,
  organizationId: string | undefined,
): Promise<ComposedMessage> {
  const parsed = original.props.safeParse(rawProps);
  if (!parsed.success) {
    throw new MailPropsError(
      `Invalid props for email ${original.id}: ${describeIssues(parsed.error.issues)}`,
    );
  }
  const organizationName =
    organizationId === undefined
      ? null
      : await loadOrganizationNameOrNull(organizationId);
  const context = {
    locale,
    props: parsed.data as z.output<S>,
    messages:
      template.messages === undefined
        ? undefined
        : pickMessages(template.messages, locale),
    organizationName,
  };
  const layout = await loadLayoutContext(locale, organizationName);
  const rendered = await renderEmail(template.render(context), layout);
  return {
    subject: template.subject(context),
    html: rendered.html,
    text: template.text?.(context) ?? rendered.text,
    templateId: original.id,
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
  template: EmailDefinition<z.ZodType, unknown> | undefined,
  locale: Locale,
): Promise<ComposedMessage> {
  if ("template" in input && template !== undefined) {
    return composeFromTemplate(
      input.template,
      template,
      input.props,
      locale,
      input.organizationId,
    );
  }
  return composeRaw(input as Extract<SendEmailInput, { trustedHtml: string }>);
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

type SenderOptions = { replyTo?: string; senderName?: string };

function senderOptionsOf(input: SenderOptions): SenderOptions {
  return {
    ...(input.replyTo === undefined ? {} : { replyTo: input.replyTo }),
    ...(input.senderName === undefined ? {} : { senderName: input.senderName }),
  };
}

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

async function resolveInputTemplate(
  input: SendEmailInput,
): Promise<EmailDefinition<z.ZodType, unknown> | undefined> {
  if (!("template" in input)) {
    return undefined;
  }
  // WHY: the server registry loads subscribers that import this file, so it is read lazily.
  const { gatoConfig } = await import("@/server-registry.generated");
  return resolveTemplate(input.template, gatoConfig);
}

function refuseSenderOptions(input: SenderOptions): MailErrorCode | null {
  if (input.replyTo !== undefined && !isSingleAddress(input.replyTo)) {
    return "mail.invalid-recipient";
  }
  if (input.senderName !== undefined && !isValidSenderName(input.senderName)) {
    return "mail.invalid-header";
  }
  return null;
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
        ...senderOptionsOf(input),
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

async function deliverDirectly(
  mail: DecidedMail,
  sender: SenderOptions,
): Promise<SendEmailResult> {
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
      from: resolveFrom(env.EMAIL_FROM, sender.senderName),
      to: mail.to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      headers: AUTO_SUBMITTED_HEADERS,
      ...(sender.replyTo === undefined ? {} : { replyTo: sender.replyTo }),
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
  const template = await resolveInputTemplate(input);
  const sensitive =
    isSensitive("template" in input ? input.template : undefined, input) ||
    template?.sensitive === true;
  assertDeliveryOptions(input as SendEmailInput, sensitive);
  if (!isSingleAddress(input.to)) {
    return failed("mail.invalid-recipient");
  }
  if (input.attachments !== undefined && input.attachments.length > 0) {
    return failed("mail.attachments-unsupported");
  }
  const refused = refuseSenderOptions(input);
  if (refused !== null) {
    return failed(refused);
  }
  const message = await compose(input as SendEmailInput, template, locale);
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
    replyTo: input.replyTo ?? null,
  };
  const sender = senderOptionsOf(input);
  const delivery = input.delivery ?? "auto";
  if (sensitive || delivery === "direct") {
    return deliverDirectly(mail, sender);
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
  return deliverDirectly(mail, sender);
}
