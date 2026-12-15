// @vitest-environment node
import { EventEmitter } from "node:events";
import { test } from "@fast-check/vitest";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  installShutdownFlush,
  SHUTDOWN_FLUSH_TIMEOUT_MS,
  type ShutdownFlushStep,
  type ShutdownFlushTarget,
} from "@/shared/lib/shutdown-flush";

type FakeTarget = EventEmitter &
  ShutdownFlushTarget & { exit: ReturnType<typeof vi.fn> };

function createTarget(): {
  target: FakeTarget;
  originalExit: FakeTarget["exit"];
} {
  const originalExit = vi.fn();
  const target = Object.assign(new EventEmitter(), {
    exit: originalExit,
  }) as unknown as FakeTarget;
  return { target, originalExit };
}

function recordingStep(name: string, calls: string[]): ShutdownFlushStep {
  return {
    name,
    run: async () => {
      calls.push(name);
    },
  };
}

function callExit(target: ShutdownFlushTarget, code: number): void {
  target.exit(code);
}

async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

let stderrWrites: string[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  stderrWrites = [];
  vi.spyOn(process.stderr, "write").mockImplementation(((chunk: unknown) => {
    stderrWrites.push(String(chunk));
    return true;
  }) as typeof process.stderr.write);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("SHUTDOWN_FLUSH_TIMEOUT_MS", () => {
  it("is five seconds", () => {
    expect(SHUTDOWN_FLUSH_TIMEOUT_MS).toBe(5000);
  });
});

describe("installShutdownFlush", () => {
  it("runs the steps in order after SIGTERM and then exits with Next's code 143", async () => {
    const { target, originalExit } = createTarget();
    const calls: string[] = [];
    installShutdownFlush({
      steps: [
        recordingStep("flushLogSinks", calls),
        recordingStep("flushTelemetry", calls),
      ],
      timeoutMs: 5000,
      target,
      env: {},
    });

    target.emit("SIGTERM");
    callExit(target, 143);
    await settle();

    expect(calls).toEqual(["flushLogSinks", "flushTelemetry"]);
    expect(originalExit).toHaveBeenCalledTimes(1);
    expect(originalExit).toHaveBeenCalledWith(143);
  });

  it("exits with code 130 after SIGINT", async () => {
    const { target, originalExit } = createTarget();
    const calls: string[] = [];
    installShutdownFlush({
      steps: [
        recordingStep("flushLogSinks", calls),
        recordingStep("flushTelemetry", calls),
      ],
      timeoutMs: 5000,
      target,
      env: {},
    });

    target.emit("SIGINT");
    callExit(target, 130);
    await settle();

    expect(calls).toEqual(["flushLogSinks", "flushTelemetry"]);
    expect(originalExit).toHaveBeenCalledTimes(1);
    expect(originalExit).toHaveBeenCalledWith(130);
  });

  test.prop([fc.integer({ min: 0, max: 255 })])(
    "exits with exactly the code it was called with",
    async (code) => {
      const { target, originalExit } = createTarget();
      installShutdownFlush({
        steps: [recordingStep("flushLogSinks", [])],
        timeoutMs: 5000,
        target,
        env: {},
      });

      target.emit("SIGTERM");
      callExit(target, code);
      await settle();

      expect(originalExit).toHaveBeenCalledTimes(1);
      expect(originalExit).toHaveBeenCalledWith(code);
    },
  );

  it("does not exit before the steps have resolved", async () => {
    const { target, originalExit } = createTarget();
    let release: () => void = () => {};
    installShutdownFlush({
      steps: [
        {
          name: "flushLogSinks",
          run: () =>
            new Promise<void>((resolve) => {
              release = resolve;
            }),
        },
      ],
      timeoutMs: 5000,
      target,
      env: {},
    });

    target.emit("SIGTERM");
    callExit(target, 143);
    await settle();

    expect(originalExit).not.toHaveBeenCalled();

    release();
    await settle();

    expect(originalExit).toHaveBeenCalledWith(143);
  });

  it("starts the second step only after the first one resolved", async () => {
    const { target } = createTarget();
    const calls: string[] = [];
    let releaseFirst: () => void = () => {};
    installShutdownFlush({
      steps: [
        {
          name: "flushLogSinks",
          run: () =>
            new Promise<void>((resolve) => {
              calls.push("flushLogSinks");
              releaseFirst = resolve;
            }),
        },
        recordingStep("flushTelemetry", calls),
      ],
      timeoutMs: 5000,
      target,
      env: {},
    });

    target.emit("SIGTERM");
    callExit(target, 143);
    await settle();

    expect(calls).toEqual(["flushLogSinks"]);

    releaseFirst();
    await settle();

    expect(calls).toEqual(["flushLogSinks", "flushTelemetry"]);
  });

  it("leaves exit untouched and runs nothing before a signal", () => {
    const { target, originalExit } = createTarget();
    const calls: string[] = [];
    installShutdownFlush({
      steps: [recordingStep("flushLogSinks", calls)],
      timeoutMs: 5000,
      target,
      env: {},
    });

    expect(target.exit).toBe(originalExit);
    expect(calls).toEqual([]);
  });

  it("passes an exit without a prior signal straight through", () => {
    const { target, originalExit } = createTarget();
    const calls: string[] = [];
    installShutdownFlush({
      steps: [
        recordingStep("flushLogSinks", calls),
        recordingStep("flushTelemetry", calls),
      ],
      timeoutMs: 5000,
      target,
      env: {},
    });

    callExit(target, 1);

    expect(originalExit).toHaveBeenCalledTimes(1);
    expect(originalExit).toHaveBeenCalledWith(1);
    expect(calls).toEqual([]);
  });

  it("wraps exit only once after a signal", () => {
    const { target } = createTarget();
    installShutdownFlush({
      steps: [recordingStep("flushLogSinks", [])],
      timeoutMs: 5000,
      target,
      env: {},
    });

    target.emit("SIGTERM");
    const wrapped = target.exit;
    target.emit("SIGINT");

    expect(target.exit).toBe(wrapped);
  });

  it("reports a failing step on stderr, still runs the next step and exits with Next's code", async () => {
    const { target, originalExit } = createTarget();
    const calls: string[] = [];
    installShutdownFlush({
      steps: [
        {
          name: "flushLogSinks",
          run: async () => {
            throw new Error("x");
          },
        },
        recordingStep("flushTelemetry", calls),
      ],
      timeoutMs: 5000,
      target,
      env: {},
    });

    target.emit("SIGTERM");
    callExit(target, 143);
    await settle();

    expect(stderrWrites).toEqual([
      'shutdown flush step "flushLogSinks" failed: Error\n',
    ]);
    expect(calls).toEqual(["flushTelemetry"]);
    expect(originalExit).toHaveBeenCalledTimes(1);
    expect(originalExit).toHaveBeenCalledWith(143);
  });

  it("never prints the message of a failing step, only the error name", async () => {
    const { target, originalExit } = createTarget();
    installShutdownFlush({
      steps: [
        {
          name: "flushLogSinks",
          run: async () => {
            throw new TypeError("push failed api_key=SECRET123");
          },
        },
      ],
      timeoutMs: 5000,
      target,
      env: {},
    });

    target.emit("SIGTERM");
    callExit(target, 143);
    await settle();

    expect(stderrWrites).toEqual([
      'shutdown flush step "flushLogSinks" failed: TypeError\n',
    ]);
    expect(stderrWrites.join("")).not.toContain("SECRET123");
    expect(originalExit).toHaveBeenCalledWith(143);
  });

  it("prints failed: unknown for a step that rejects with a non-Error value", async () => {
    const { target, originalExit } = createTarget();
    installShutdownFlush({
      steps: [
        {
          name: "flushLogSinks",
          run: () => Promise.reject("api_key=SECRET123"),
        },
      ],
      timeoutMs: 5000,
      target,
      env: {},
    });

    target.emit("SIGTERM");
    callExit(target, 143);
    await settle();

    expect(stderrWrites).toEqual([
      'shutdown flush step "flushLogSinks" failed: unknown\n',
    ]);
    expect(originalExit).toHaveBeenCalledWith(143);
  });

  it("exits with Next's code once the overall timeout elapses on a hanging step", async () => {
    const { target, originalExit } = createTarget();
    installShutdownFlush({
      steps: [
        { name: "flushLogSinks", run: () => new Promise<void>(() => {}) },
      ],
      timeoutMs: 50,
      target,
      env: {},
    });

    target.emit("SIGTERM");
    callExit(target, 143);
    await vi.advanceTimersByTimeAsync(49);

    expect(originalExit).not.toHaveBeenCalled();
    expect(stderrWrites).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);

    expect(stderrWrites).toEqual(["shutdown flush timed out after 50 ms\n"]);
    expect(originalExit).toHaveBeenCalledTimes(1);
    expect(originalExit).toHaveBeenCalledWith(143);
  });

  it("does not report a timeout and leaves no timer when the steps finish in time", async () => {
    const { target, originalExit } = createTarget();
    installShutdownFlush({
      steps: [recordingStep("flushLogSinks", [])],
      timeoutMs: 50,
      target,
      env: {},
    });

    target.emit("SIGTERM");
    callExit(target, 143);
    await settle();
    await vi.advanceTimersByTimeAsync(1000);

    expect(stderrWrites).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    expect(originalExit).toHaveBeenCalledTimes(1);
  });

  it("runs the steps and the original exit once when exit is called twice before the steps resolve", async () => {
    const { target, originalExit } = createTarget();
    const calls: string[] = [];
    let release: () => void = () => {};
    installShutdownFlush({
      steps: [
        {
          name: "flushLogSinks",
          run: () =>
            new Promise<void>((resolve) => {
              calls.push("flushLogSinks");
              release = resolve;
            }),
        },
        recordingStep("flushTelemetry", calls),
      ],
      timeoutMs: 5000,
      target,
      env: {},
    });

    target.emit("SIGTERM");
    callExit(target, 143);
    callExit(target, 143);
    await settle();
    release();
    await settle();

    expect(calls).toEqual(["flushLogSinks", "flushTelemetry"]);
    expect(originalExit).toHaveBeenCalledTimes(1);
    expect(originalExit).toHaveBeenCalledWith(143);
  });

  it("registers one SIGTERM and one SIGINT listener when installed twice on the same target", () => {
    const { target } = createTarget();
    const input = {
      steps: [recordingStep("flushLogSinks", [])],
      timeoutMs: 5000,
      target,
      env: {},
    };

    installShutdownFlush(input);
    installShutdownFlush(input);

    expect(target.listenerCount("SIGTERM")).toBe(1);
    expect(target.listenerCount("SIGINT")).toBe(1);
  });

  it("installs independently on a different target", () => {
    const first = createTarget().target;
    const second = createTarget().target;
    const steps = [recordingStep("flushLogSinks", [])];

    installShutdownFlush({ steps, timeoutMs: 5000, target: first, env: {} });
    installShutdownFlush({ steps, timeoutMs: 5000, target: second, env: {} });

    expect(first.listenerCount("SIGTERM")).toBe(1);
    expect(second.listenerCount("SIGTERM")).toBe(1);
  });

  it("installs nothing when NEXT_MANUAL_SIG_HANDLE is set", () => {
    const { target, originalExit } = createTarget();
    installShutdownFlush({
      steps: [recordingStep("flushLogSinks", [])],
      timeoutMs: 5000,
      target,
      env: { NEXT_MANUAL_SIG_HANDLE: "true" },
    });

    expect(target.listenerCount("SIGTERM")).toBe(0);
    expect(target.listenerCount("SIGINT")).toBe(0);
    expect(target.exit).toBe(originalExit);
  });

  it("installs listeners when NEXT_MANUAL_SIG_HANDLE is absent", () => {
    const { target } = createTarget();
    installShutdownFlush({
      steps: [recordingStep("flushLogSinks", [])],
      timeoutMs: 5000,
      target,
      env: { OTHER: "true" },
    });

    expect(target.listenerCount("SIGTERM")).toBe(1);
    expect(target.listenerCount("SIGINT")).toBe(1);
  });
});
