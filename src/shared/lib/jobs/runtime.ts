import type { JobEnqueueResult } from "./define-jobs";
import type { JobEnvelope } from "./envelope";

export interface JobOrigin {
  organizationId: string | null;
  actorUserId: string | null;
  serviceMode: boolean;
  reason?: string;
}

export interface JobOutboxEntry {
  job: string;
  organizationId: string | null;
  envelope: JobEnvelope;
  keyHash: string | null;
  coalesceKey: string | null;
  traceparent: string | null;
  delayMs: number;
}

export interface JobRuntime {
  via?: "direct" | "outbox";
  enqueue(
    entry: JobOutboxEntry,
    options: { tx?: unknown },
  ): Promise<JobEnqueueResult>;
}

export class JobsUnavailableError extends Error {
  name = "JobsUnavailableError";

  constructor() {
    super("jobs module is not installed or disabled");
  }
}

export type JobPayloadErrorCode =
  "unknown-job" | "too-large" | "scope-mismatch" | "invalid-payload";

export class JobPayloadError extends Error {
  name = "JobPayloadError";
  code: JobPayloadErrorCode;

  constructor(message: string, code: JobPayloadErrorCode = "invalid-payload") {
    super(message);
    this.code = code;
  }
}

export class JobOptionsError extends Error {
  name = "JobOptionsError";
}

export class JobFailure extends Error {
  name = "JobFailure";
  readonly retryable: boolean;

  constructor(message: string, options: { retryable: boolean }) {
    super(message);
    this.retryable = options.retryable;
  }
}

export class JobTimeoutError extends Error {
  name = "JobTimeoutError";
}
