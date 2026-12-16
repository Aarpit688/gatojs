import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generate } from "../index.js";

const failure = vi.hoisted(() => ({ code: null as string | null }));

vi.mock("node:fs/promises", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...original,
    readdir: async (...args: Parameters<typeof original.readdir>) => {
      const [path] = args;
      if (
        failure.code !== null &&
        String(path).endsWith(["src", "app", "messages"].join(sep))
      ) {
        throw Object.assign(new Error(`${failure.code}: ${String(path)}`), {
          code: failure.code,
        });
      }
      return original.readdir(...args);
    },
  };
});

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const tmpDirs: string[] = [];

async function copyFixture(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "gato-generate-readdir-"));
  tmpDirs.push(dir);
  await cp(join(fixturesDir, "minimal"), dir, { recursive: true });
  return dir;
}

afterEach(async () => {
  failure.code = null;
  await Promise.all(
    tmpDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("generate: reading src/app/messages", () => {
  it("rejects when listing the messages folder fails with EACCES", async () => {
    const dir = await copyFixture();
    failure.code = "EACCES";

    await expect(generate(dir)).rejects.toThrow("EACCES");
    await expect(
      readFile(join(dir, "src/i18n/locales.generated.ts"), "utf8"),
    ).rejects.toThrow();
  });

  it("treats a missing messages folder (ENOENT) as no extra locales", async () => {
    const dir = await copyFixture();
    failure.code = "ENOENT";

    await generate(dir);

    expect(
      await readFile(join(dir, "src/i18n/messages.generated.ts"), "utf8"),
    ).toContain("export type GatoMessages = {\n  pl: typeof corePl & {");
  });
});
