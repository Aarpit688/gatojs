// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "../../..");

const read = (relative: string): string => {
  const file = path.join(repoRoot, relative);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
};

const json = (relative: string): Record<string, unknown> =>
  JSON.parse(read(relative)) as Record<string, unknown>;

describe("the component overrides release note", () => {
  const note = read(
    "docs/notes/2026-12-14-component-overrides-release-note.md",
  );

  it.each([
    "src/gato.components.ts",
    "defineGatoComponents",
    "npm run gato -- generate",
  ])("states %s", (literal) => {
    expect(note).toContain(literal);
  });
});

describe("the versions of the component overrides release", () => {
  it("bumps core to 0.67.0", () => {
    expect(json("gato/modules/core.json").version).toBe("0.67.0");
  });

  it("bumps gato-cli to 0.30.0", () => {
    expect(json("packages/gato-cli/package.json").version).toBe("0.30.0");
  });

  it("bumps create-gato-app to 0.4.14 pinning gato-cli 0.30.0", () => {
    const creator = json("packages/create-gato-app/package.json");
    expect(creator.version).toBe("0.4.14");
    expect((creator.dependencies as Record<string, string>)["gato-cli"]).toBe(
      "0.30.0",
    );
  });
});
