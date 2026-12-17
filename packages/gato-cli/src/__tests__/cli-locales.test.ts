import { describe, expect, it } from "vitest";
import { runMetaCommand, usage } from "../cli.js";

const npm = { distribution: "npm", version: "1.2.3" } as const;

describe("gato locales in the usage and the command list", () => {
  it("npm usage lists the set and fill lines", () => {
    const lines = usage("npm").split("\n");
    expect(lines).toContain("  gato locales [<codes>] [--default <code>]");
    expect(lines).toContain("  gato locales fill <code>");
  });

  it("bundle usage lists the set and fill lines with npm run gato --", () => {
    const lines = usage("bundle").split("\n");
    expect(lines).toContain(
      "  npm run gato -- locales [<codes>] [--default <code>]",
    );
    expect(lines).toContain("  npm run gato -- locales fill <code>");
  });

  it.each([
    [["locales"]],
    [["locales", "de,en"]],
    [["locales", "de,en", "--default", "de"]],
    [["locales", "fill", "de"]],
  ])("%j is a known command", (argv) => {
    expect(runMetaCommand(argv, npm)).toBeNull();
  });
});
