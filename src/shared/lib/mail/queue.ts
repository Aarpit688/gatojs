import {
  JobOptionsError,
  JobPayloadError,
  JobsUnavailableError,
  type JobOrigin,
} from "@/shared/lib/jobs/runtime";
import type { MailAttachmentReference } from "./attachment-sources";

const ORGANIZATION_MAIL_JOB = "jobs.send-mail";
const SYSTEM_MAIL_JOB = "jobs.send-system-mail";

export type QueuedMail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  templateId: string | null;
  replyTo?: string;
  senderName?: string;
  attachments?: MailAttachmentReference[];
};

export type EnqueueMailOptions = {
  organizationId: string | null;
  idempotencyKey?: string;
  tx?: unknown;
};

export type QueueRefusal =
  "unavailable" | "unknown-job" | "too-large" | "refused";

export type EnqueueMailOutcome =
  { queued: true } | { queued: false; reason: QueueRefusal };

function mailPayload(message: QueuedMail): Record<string, unknown> {
  const payload = {
    to: message.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
  };
  return {
    ...payload,
    ...(message.templateId === null ? {} : { templateId: message.templateId }),
    ...(message.replyTo === undefined ? {} : { replyTo: message.replyTo }),
    ...(message.senderName === undefined
      ? {}
      : { senderName: message.senderName }),
    ...(message.attachments === undefined || message.attachments.length === 0
      ? {}
      : { attachments: message.attachments }),
  };
}

function refusalOf(error: unknown): QueueRefusal | null {
  if (error instanceof JobsUnavailableError) {
    return "unavailable";
  }
  if (error instanceof JobPayloadError) {
    return error.code === "unknown-job" || error.code === "too-large"
      ? error.code
      : "refused";
  }
  return error instanceof JobOptionsError ? "refused" : null;
}

async function hasJobRuntime(): Promise<boolean> {
  // WHY: the server registry loads subscribers that import the mail API, so it is read lazily.
  const { jobRuntimes } = await import("@/server-registry.generated");
  return jobRuntimes.length > 0;
}

export async function enqueueMail(
  message: QueuedMail,
  options: EnqueueMailOptions,
): Promise<EnqueueMailOutcome> {
  if (!(await hasJobRuntime())) {
    return { queued: false, reason: "unavailable" };
  }
  const { enqueueJob } = await import("@/shared/lib/jobs/enqueue-job");
  const origin: JobOrigin = {
    organizationId: options.organizationId,
    actorUserId: null,
    serviceMode: false,
    reason: "mail",
  };
  const job =
    options.organizationId === null ? SYSTEM_MAIL_JOB : ORGANIZATION_MAIL_JOB;
  try {
    await enqueueJob(origin, job, mailPayload(message), {
      jobKey: options.idempotencyKey,
      tx: options.tx,
    });
    return { queued: true };
  } catch (error) {
    const reason = refusalOf(error);
    if (reason === null) {
      throw error;
    }
    return { queued: false, reason };
  }
}
