// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "../..");
const readme = readFileSync(path.join(repoRoot, "README.md"), "utf8");

const POLISH_DIACRITICS = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;

function lineContaining(fragment: string): string {
  return readme.split("\n").find((line) => line.includes(fragment)) ?? "";
}

describe("seed README", () => {
  it.each([
    "docker compose --profile s3 up -d",
    "`worker:build`",
    "`worker:start`",
    "npm run gato -- doctor --jobs",
    "/admin/jobs",
    "https://docs.gatojs.com/modules/jobs",
  ])("mentions %s", (literal) => {
    expect(readme).toContain(literal);
  });

  it("writes the S3 profile line only for projects with the storage module", () => {
    const line = lineContaining("--profile s3");

    expect(line).toContain("if you have the `storage` module");
    expect(line).not.toContain("`uploads`");
    expect(line).not.toContain("if you don't have");
  });

  it("writes the jobs line conditionally", () => {
    expect(lineContaining("`worker:start`")).toContain(
      "if you have the `jobs` module",
    );
  });

  it("explains that migrate deploy only applies existing migrations", () => {
    expect(readme).toContain("prisma migrate deploy");
    expect(readme).toContain("No pending migrations");
  });

  it("keeps the project name placeholder in the title", () => {
    expect(readme.split("\n")[0]).toBe("# Gato Project");
    expect(readme).toContain("gato_project_e2e");
  });

  it.each([
    "## Getting started",
    "## Environment variables",
    "## Commands",
    "### E2E",
    "## Railway",
    "## GatoJS modules",
    "## GatoJS",
  ])("has the section heading %s", (heading) => {
    expect(readme.split("\n")).toContain(heading);
  });

  it("is written in English, without Polish diacritics", () => {
    expect(readme).not.toMatch(POLISH_DIACRITICS);
  });

  it("never uses the npm run form for worker scripts", () => {
    expect(readme).not.toMatch(/npm run worker:/);
  });

  it("never mentions the old wa-worker image name", () => {
    expect(readme).not.toContain("wa-worker");
  });
});
