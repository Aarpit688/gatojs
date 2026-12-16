import { fc, test } from "@fast-check/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const configFile = vi.hoisted(() => ({}) as Record<string, unknown>);

vi.mock("@/gato.config", () => ({ default: configFile }));

import { homePathOf } from "../home-path";

describe("homePathOf", () => {
  it("returns /dashboard when the config has no app settings", () => {
    expect(homePathOf({})).toBe("/dashboard");
  });

  it("returns /dashboard when the app settings have no home path", () => {
    expect(homePathOf({ app: { name: "Acme" } })).toBe("/dashboard");
  });

  it("returns the configured home path", () => {
    expect(homePathOf({ app: { homePath: "/projects" } })).toBe("/projects");
  });

  it("returns a nested configured home path unchanged", () => {
    expect(homePathOf({ app: { homePath: "/reports/overview" } })).toBe(
      "/reports/overview",
    );
  });

  test.prop([
    fc.stringMatching(/^\/[a-z][a-z0-9-]{0,20}(\/[a-z0-9-]{1,10}){0,2}$/),
  ])("a configured home path always wins over the default", (homePath) => {
    expect(homePathOf({ app: { homePath } })).toBe(homePath);
  });
});

describe("homePath", () => {
  beforeEach(() => {
    delete configFile.app;
    vi.resetModules();
  });

  it("returns /dashboard when gato.config.ts sets no home path", async () => {
    const { homePath } = await import("../home-path");

    expect(homePath()).toBe("/dashboard");
  });

  it("returns app.homePath from gato.config.ts", async () => {
    configFile.app = { homePath: "/projects" };
    const { homePath } = await import("../home-path");

    expect(homePath()).toBe("/projects");
  });
});
