import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("scripts/admin-create.ts", () => {
  it("passes the terminal check of stdout to adminCreate", () => {
    const source = readFileSync(
      join(import.meta.dirname, "..", "..", "admin-create.ts"),
      "utf8",
    );

    expect(source).toContain("interactive: process.stdout.isTTY === true");
  });
});
