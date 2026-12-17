import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { test } from "@fast-check/vitest";

vi.mock("@/gato.config", () => ({
  default: { app: { homePath: "/projects" } },
}));

import * as safeNextPathModule from "../safe-next-path";
import { safeNextPath } from "../safe-next-path";

describe("safeNextPath with app.homePath set to /projects", () => {
  it("no longer exports a hard-coded default path", () => {
    expect(safeNextPathModule).not.toHaveProperty("DEFAULT_NEXT_PATH");
  });

  it("falls back to the configured home path without a value", () => {
    expect(safeNextPath(undefined)).toBe("/projects");
  });

  it("falls back to the configured home path for a protocol-relative url", () => {
    expect(safeNextPath("//evil.com")).toBe("/projects");
  });

  it.each([
    ["null", null],
    ["an empty string", ""],
    ["an absolute https url", "https://evil.example/x"],
    ["a slash-backslash url", "/\\evil.example"],
    ["a path with a control character", "/ok\nx"],
  ])("falls back to the configured home path for %s", (_label, value) => {
    expect(safeNextPath(value)).toBe("/projects");
  });

  it("keeps an accepted local path instead of the home path", () => {
    expect(safeNextPath("/users")).toBe("/users");
  });

  it("an explicit fallback still wins over the configured home path", () => {
    expect(safeNextPath("//evil.com", "/home")).toBe("/home");
  });

  test.prop([fc.string({ unit: "binary" }).filter((s) => !s.startsWith("/"))])(
    "returns the configured home path for any string not starting with a slash",
    (value) => {
      expect(safeNextPath(value)).toBe("/projects");
    },
  );
});
