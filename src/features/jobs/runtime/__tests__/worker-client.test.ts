// @vitest-environment node
import { EventEmitter } from "node:events";
import type { Logger } from "@gatojs/observability";
import type { Worker } from "bullmq";
import { describe, expect, it } from "vitest";
import type { FailedJob } from "../failed-report";
import { attachWorkerListeners, workerTimingOptions } from "../worker-client";

type LogLevel = "debug" | "info" | "warn" | "error";

interface LogEntry {
  level: LogLevel;
  message: string;
  attributes: Record<string, unknown> | undefined;
}

function recordingLogger(): Logger & { entries: LogEntry[] } {
  const entries: LogEntry[] = [];
  const method =
    (level: LogLevel) =>
    (message: string, attributes?: Record<string, unknown>) => {
      entries.push({ level, message, attributes });
    };
  return {
    entries,
    debug: method("debug"),
    info: method("info"),
    warn: method("warn"),
    error: method("error"),
  };
}

function failedJob(overrides: Partial<FailedJob> = {}): FailedJob {
  return {
    id: "job-1",
    name: "x.y",
    data: {},
    attemptsMade: 3,
    failedReason: "boom",
    updateData: async () => undefined,
    ...overrides,
  };
}

function setup() {
  const emitter = new EventEmitter();
  const log = recordingLogger();
  const reported: FailedJob[] = [];
  const logError = attachWorkerListeners(emitter as unknown as Worker, {
    job: "x.y",
    log,
    reporter: {
      report: async (job) => {
        reported.push(job);
        return true;
      },
    },
  });
  return { emitter, log, reported, logError };
}

describe("attachWorkerListeners", () => {
  it("logs a worker error event at error with the job name", () => {
    const { emitter, log } = setup();

    emitter.emit("error", new Error("ECONNREFUSED"));

    expect(log.entries).toStrictEqual([
      {
        level: "error",
        message: "redis connection error",
        attributes: { error: "ECONNREFUSED", job: "x.y" },
      },
    ]);
  });

  it("returns the same throttled logger, which also names the job", () => {
    const { log, logError } = setup();

    logError(new Error("run failed"));

    expect(log.entries).toStrictEqual([
      {
        level: "error",
        message: "redis connection error",
        attributes: { error: "run failed", job: "x.y" },
      },
    ]);
  });

  it("reports a final failure from the failed event", () => {
    const { emitter, reported } = setup();
    const job = failedJob({ finishedOn: 1_764_410_000_000 });

    emitter.emit("failed", job, new Error("boom"));

    expect(reported).toStrictEqual([job]);
  });

  it("does not report a failed attempt that will be retried", () => {
    const { emitter, reported } = setup();

    emitter.emit("failed", failedJob(), new Error("boom"));

    expect(reported).toStrictEqual([]);
  });

  it("ignores a failed event without a job", () => {
    const { emitter, reported } = setup();

    emitter.emit("failed", undefined, new Error("boom"));

    expect(reported).toStrictEqual([]);
  });
});

function billingSetup() {
  const emitter = new EventEmitter();
  const log = recordingLogger();
  const reported: FailedJob[] = [];
  attachWorkerListeners(emitter as unknown as Worker, {
    job: "billing.sync",
    log,
    reporter: {
      report: async (job) => {
        reported.push(job);
        return true;
      },
    },
  });
  return { emitter, log, reported };
}

function billingJob(overrides: Partial<FailedJob> = {}): FailedJob {
  return failedJob({
    id: "42",
    name: "billing.sync",
    attemptsMade: 1,
    finishedOn: undefined,
    data: {
      v: 1,
      organizationId: "org-a",
      actorUserId: null,
      serviceMode: false,
      cause: null,
      trace: null,
      failedReportedAt: null,
      payload: {},
    },
    ...overrides,
  });
}

describe("attachWorkerListeners: every failed attempt is logged", () => {
  it("logs a retried attempt at warn with the error name only and does not report it", () => {
    const { emitter, log, reported } = billingSetup();

    emitter.emit("failed", billingJob(), new TypeError("card 4242 declined"));

    expect(log.entries).toStrictEqual([
      {
        level: "warn",
        message: "job attempt failed",
        attributes: {
          job: "billing.sync",
          jobId: "42",
          attempt: 1,
          final: false,
          organizationId: "org-a",
          error: "TypeError",
        },
      },
    ]);
    expect(JSON.stringify(log.entries)).not.toContain("4242");
    expect(reported).toStrictEqual([]);
  });

  it("logs the last attempt at error and reports it once", () => {
    const { emitter, log, reported } = billingSetup();
    const job = billingJob({ attemptsMade: 3, finishedOn: 1_765_800_000_000 });

    emitter.emit("failed", job, new TypeError("card 4242 declined"));

    expect(log.entries).toStrictEqual([
      {
        level: "error",
        message: "job attempt failed",
        attributes: {
          job: "billing.sync",
          jobId: "42",
          attempt: 3,
          final: true,
          organizationId: "org-a",
          error: "TypeError",
        },
      },
    ]);
    expect(JSON.stringify(log.entries)).not.toContain("4242");
    expect(reported).toStrictEqual([job]);
  });

  it("logs organizationId null when the data is not an envelope", () => {
    const { emitter, log } = billingSetup();

    emitter.emit(
      "failed",
      billingJob({ data: { not: "an envelope" } }),
      new Error("x"),
    );

    expect(log.entries).toStrictEqual([
      {
        level: "warn",
        message: "job attempt failed",
        attributes: {
          job: "billing.sync",
          jobId: "42",
          attempt: 1,
          final: false,
          organizationId: null,
          error: "Error",
        },
      },
    ]);
  });

  it("logs a failed event without a job at warn with the job and error name", () => {
    const { emitter, log, reported } = billingSetup();

    emitter.emit("failed", undefined, new Error("x"));

    expect(log.entries).toStrictEqual([
      {
        level: "warn",
        message: "job attempt failed",
        attributes: { job: "billing.sync", error: "Error" },
      },
    ]);
    expect(reported).toStrictEqual([]);
  });

  it("never puts the payload in the log", () => {
    const { emitter, log } = billingSetup();
    const job = billingJob();
    (job.data as { payload: Record<string, unknown> }).payload = {
      note: "payload-secret-77",
    };

    emitter.emit("failed", job, new Error("x"));

    expect(JSON.stringify(log.entries)).not.toContain("payload-secret-77");
  });
});

describe("workerTimingOptions", () => {
  it("passes both overrides as BullMQ options", () => {
    expect(workerTimingOptions(1000, 500)).toStrictEqual({
      lockDuration: 1000,
      stalledInterval: 500,
    });
  });

  it("leaves BullMQ defaults alone when nothing is given", () => {
    expect(workerTimingOptions(undefined, undefined)).toStrictEqual({});
  });

  it("passes only the lock duration when no stalled interval is given", () => {
    expect(workerTimingOptions(30_000, undefined)).toStrictEqual({
      lockDuration: 30_000,
    });
  });
});
