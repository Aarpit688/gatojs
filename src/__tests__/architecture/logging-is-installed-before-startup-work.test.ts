// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "../../..");

function source(relative: string): string {
  return fs.readFileSync(path.join(repoRoot, relative), "utf8");
}

function indexOfCall(text: string, call: string): number {
  return text.indexOf(call);
}

describe("src/instrumentation.ts", () => {
  const text = source("src/instrumentation.ts");

  it("calls installLogging with the generated sinks and the gato config", () => {
    expect(text).toMatch(
      /installLogging\(\{\s*sinks: logSinks,\s*config: gatoConfig,?\s*\}\)/,
    );
  });

  it("installs logging before the endpoint early return", () => {
    const install = indexOfCall(text, "installLogging(");
    const earlyReturn = indexOfCall(text, "if (!endpoint && !hasDevtools)");

    expect(install).toBeGreaterThan(-1);
    expect(earlyReturn).toBeGreaterThan(-1);
    expect(install).toBeLessThan(earlyReturn);
  });

  it("installs logging after the environment is verified", () => {
    const verify = indexOfCall(text, "verifyEnvOnStartup(process.env");
    const install = indexOfCall(text, "installLogging(");

    expect(verify).toBeGreaterThan(-1);
    expect(verify).toBeLessThan(install);
  });

  it("installs logging once", () => {
    expect(text.split("installLogging(")).toHaveLength(2);
  });
});

describe("src/shared/lib/logging-setup.ts", () => {
  const relative = "src/shared/lib/logging-setup.ts";

  it("imports nothing from next, react or the generated client registry", () => {
    const text = source(relative);

    expect(text).not.toMatch(/from "next(\/|-intl|")/);
    expect(text).not.toMatch(/from "react(\/|-dom|")/);
    expect(text).not.toContain("modules.client.generated");
  });
});

describe("src/instrumentation.ts shutdown flush", () => {
  const text = source("src/instrumentation.ts");

  it("installs the shutdown flush once", () => {
    expect(text.split("installShutdownFlush(")).toHaveLength(2);
  });

  it("installs the shutdown flush after the runtime guard and logging, before the endpoint early return", () => {
    const guard = indexOfCall(text, 'NEXT_RUNTIME !== "nodejs"');
    const logging = indexOfCall(text, "installLogging(");
    const flush = indexOfCall(text, "installShutdownFlush(");
    const earlyReturn = indexOfCall(text, "if (!endpoint && !hasDevtools)");

    expect(flush).toBeGreaterThan(-1);
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(flush);
    expect(logging).toBeLessThan(flush);
    expect(flush).toBeLessThan(earlyReturn);
  });

  it("lists the log sink step before the telemetry step", () => {
    const sinks = indexOfCall(text, '"flushLogSinks"');
    const telemetry = indexOfCall(text, '"flushTelemetry"');

    expect(sinks).toBeGreaterThan(-1);
    expect(telemetry).toBeGreaterThan(sinks);
  });

  it("flushes the log sinks with the shared sink timeout and caps the flush at SHUTDOWN_FLUSH_TIMEOUT_MS", () => {
    expect(text).toMatch(/flushLogSinks\(LOG_SINK_FLUSH_TIMEOUT_MS\)/);
    expect(text).toMatch(/timeoutMs:\s*SHUTDOWN_FLUSH_TIMEOUT_MS/);
  });
});

describe("src/shared/lib/shutdown-flush.ts", () => {
  it("imports nothing from next or react", () => {
    const text = source("src/shared/lib/shutdown-flush.ts");

    expect(text).not.toMatch(/from "next(\/|-intl|")/);
    expect(text).not.toMatch(/from "react(\/|-dom|")/);
  });
});
