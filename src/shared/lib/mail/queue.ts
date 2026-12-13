import {
  JobOptionsError,
  JobPayloadError,
  JobsUnavailableError,
  type JobOrigin,
} from "@/shared/lib/jobs/runtime";

const ORGANIZATION_MAIL_JOB = "jobs.send-mail";
const SYSTEM_MAIL_JOB = "jobs.send-system-mail";

const UNKNOWN_JOB = /^unknown job /;
const OVER_SIZE_LIMIT = / byte limit$/;

export type QueuedMail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  templateId: string | null;
};

export type EnqueueMailOptions = {
  organizationId: string | null;
  idempotencyKey?: string;
  tx?: unknown;
};

export type QueueRefusal =
  "unavailable" | "unknown-job" | "too-large" | "refused";

export type EnqueueMailOutcome =
  | { queued: true }
  | { queued: false; reason: QueueRefusal; detail: string | null };

function mailPayload(message: QueuedMail): Record<string, string> {
  const payload = {
    to: message.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
  };
  return message.templateId === null
    ? payload
    : { ...payload, templateId: message.templateId };
}

function refusalOf(error: unknown): QueueRefusal | null {
  if (error instanceof JobsUnavailableError) {
    return "unavailable";
  }
  if (error instanceof JobPayloadError) {
    if (UNKNOWN_JOB.test(error.message)) {
      return "unknown-job";
    }
    return OVER_SIZE_LIMIT.test(error.message) ? "too-large" : "refused";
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
    return { queued: false, reason: "unavailable", detail: null };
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
    return { queued: false, reason, detail: (error as Error).message };
  }
}
