import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProject, removeTempDirs } from "../../__tests__/helpers.js";
import { readState, writeState } from "../../manifest/state.js";
import type { Runner } from "../../process/runner.js";
import { remove } from "../remove.js";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

let runner: ReturnType<typeof vi.fn<Runner>>;
let log: ReturnType<typeof vi.fn<(line: string) => void>>;

beforeEach(() => {
  runner = vi.fn<Runner>(async () => {});
  log = vi.fn<(line: string) => void>();
});

afterEach(async () => {
  await removeTempDirs();
});

async function put(dir: string, path: string, content: string) {
  await mkdir(dirname(join(dir, path)), { recursive: true });
  await writeFile(join(dir, path), content);
}

function options(dir: string, module: string) {
  return {
    projectDir: dir,
    module,
    force: false,
    install: false,
    runner,
    log,
  };
}

function logged(): string {
  return log.mock.calls.map(([line]) => line).join("\n");
}

describe("remove: generated locale files", () => {
  it("deletes de.json and fr.json next to the shipped pl.json and removes the empty feature directory", async () => {
    const dir = await createProject("app", ["demo"]);
    await put(dir, "src/features/demo/i18n/de.json", '{"title":"Demo"}\n');
    await put(dir, "src/features/demo/i18n/fr.json", '{"title":"Demo"}\n');

    await remove(options(dir, "demo"));

    expect(existsSync(join(dir, "src/features/demo/i18n/de.json"))).toBe(false);
    expect(existsSync(join(dir, "src/features/demo/i18n/fr.json"))).toBe(false);
    expect(existsSync(join(dir, "src/features/demo/i18n"))).toBe(false);
    expect(existsSync(join(dir, "src/features/demo"))).toBe(false);
  });

  it("deletes a regional locale file such as pt-BR.json", async () => {
    const dir = await createProject("app", ["demo"]);
    await put(dir, "src/features/demo/i18n/pt-BR.json", "{}\n");

    await remove(options(dir, "demo"));

    expect(existsSync(join(dir, "src/features/demo"))).toBe(false);
  });

  it("lists the deleted generated locale files sorted, one per line", async () => {
    const dir = await createProject("app", ["demo"]);
    await put(dir, "src/features/demo/i18n/fr.json", "{}\n");
    await put(dir, "src/features/demo/i18n/de.json", "{}\n");

    await remove(options(dir, "demo"));

    expect(logged()).toContain(
      "Removed generated locale files of demo:\n  src/features/demo/i18n/de.json\n  src/features/demo/i18n/fr.json",
    );
  });

  it("logs no generated locale files line when the module has none", async () => {
    const dir = await createProject("app", ["demo"]);

    await remove(options(dir, "demo"));

    expect(logged()).not.toContain("Removed generated locale files");
  });

  it("keeps the migration command as the last log line", async () => {
    const dir = await createProject("app", ["demo"]);
    await put(dir, "src/features/demo/i18n/de.json", "{}\n");

    await remove(options(dir, "demo"));

    expect(log.mock.calls.at(-1)).toEqual([
      "npx prisma migrate dev --name remove-demo",
    ]);
  });

  it("keeps another module's generated locale file", async () => {
    const dir = await createProject("app", ["demo", "needs-demo"]);
    await put(dir, "src/features/demo/i18n/de.json", '{"title":"Demo"}\n');
    await put(dir, "src/features/needs-demo/i18n/de.json", "{}\n");
    await put(dir, "src/features/auth/i18n/de.json", '{"a":"b"}\n');

    await remove(options(dir, "needs-demo"));

    expect(existsSync(join(dir, "src/features/needs-demo"))).toBe(false);
    expect(
      await readFile(join(dir, "src/features/demo/i18n/de.json"), "utf8"),
    ).toBe('{"title":"Demo"}\n');
    expect(
      await readFile(join(dir, "src/features/auth/i18n/de.json"), "utf8"),
    ).toBe('{"a":"b"}\n');
    expect(logged()).not.toContain("src/features/demo/i18n/de.json");
  });

  it("keeps non-locale files in the i18n directory and does not list them", async () => {
    const dir = await createProject("app", ["demo"]);
    await put(dir, "src/features/demo/i18n/de.json", "{}\n");
    await put(dir, "src/features/demo/i18n/README.md", "notes\n");
    await put(dir, "src/features/demo/i18n/glossary.json", "{}\n");
    await put(dir, "src/features/demo/i18n/english.json", "{}\n");

    await remove(options(dir, "demo"));

    expect(existsSync(join(dir, "src/features/demo/i18n/de.json"))).toBe(false);
    expect(
      await readFile(join(dir, "src/features/demo/i18n/README.md"), "utf8"),
    ).toBe("notes\n");
    expect(existsSync(join(dir, "src/features/demo/i18n/glossary.json"))).toBe(
      true,
    );
    expect(existsSync(join(dir, "src/features/demo/i18n/english.json"))).toBe(
      true,
    );
    expect(logged()).toContain(
      "Removed generated locale files of demo:\n  src/features/demo/i18n/de.json",
    );
    expect(logged()).not.toContain("README.md");
    expect(logged()).not.toContain("glossary.json");
  });

  it("does not touch locale-named files outside the i18n directory or in nested directories", async () => {
    const dir = await createProject("app", ["demo"]);
    await put(dir, "src/features/demo/de.json", "{}\n");
    await put(dir, "src/features/demo/i18n/extra/de.json", "{}\n");

    await remove(options(dir, "demo"));

    expect(existsSync(join(dir, "src/features/demo/de.json"))).toBe(true);
    expect(existsSync(join(dir, "src/features/demo/i18n/extra/de.json"))).toBe(
      true,
    );
  });

  it("also deletes generated locale files with --force when the module files changed", async () => {
    const dir = await createProject("app", ["demo"]);
    await put(dir, "src/features/demo/i18n/pl.json", '{"edited":true}\n');
    await put(dir, "src/features/demo/i18n/de.json", "{}\n");

    await remove({ ...options(dir, "demo"), force: true });

    expect(existsSync(join(dir, "src/features/demo"))).toBe(false);
  });

  it("deletes nothing when remove fails on changed files without --force", async () => {
    const dir = await createProject("app", ["demo"]);
    await put(dir, "src/features/demo/i18n/pl.json", '{"edited":true}\n');
    await put(dir, "src/features/demo/i18n/de.json", "{}\n");

    await expect(remove(options(dir, "demo"))).rejects.toThrow(
      "Changed files in module demo",
    );

    expect(existsSync(join(dir, "src/features/demo/i18n/de.json"))).toBe(true);
  });
});

async function setDemoManifestGlobs(
  dir: string,
  globs: string[],
): Promise<void> {
  const state = await readState(dir);
  const demo = state.modules.demo as NonNullable<
    (typeof state.modules)["demo"]
  >;
  await writeState(dir, {
    ...state,
    modules: {
      ...state.modules,
      demo: {
        ...demo,
        manifest: { ...demo.manifest, files: globs },
        files: {},
      },
    },
  });
}

describe("remove: generated locale file edge cases", () => {
  it("rejects when a feature's i18n path is a regular file", async () => {
    const dir = await createProject("app", ["demo"]);
    await setDemoManifestGlobs(dir, ["src/features/zeta/**"]);
    await put(dir, "src/features/zeta/i18n", "not a directory\n");

    await expect(remove(options(dir, "demo"))).rejects.toThrow("ENOTDIR");

    expect(existsSync(join(dir, "src/features/zeta/i18n"))).toBe(true);
  });

  it("ignores globs without a feature segment and keeps src/features/undefined", async () => {
    const dir = await createProject("app", ["demo"]);
    await setDemoManifestGlobs(dir, ["src/shared/x/**"]);
    await put(dir, "src/features/undefined/i18n/de.json", "{}\n");

    await remove(options(dir, "demo"));

    expect(existsSync(join(dir, "src/features/undefined/i18n/de.json"))).toBe(
      true,
    );
    expect(logged()).not.toContain("undefined");
    expect(logged()).not.toContain("Removed generated locale files");
  });

  it("lists generated locale files sorted by path, not by glob order", async () => {
    const dir = await createProject("app", ["demo"]);
    await setDemoManifestGlobs(dir, [
      "src/features/zeta/**",
      "src/features/alpha/**",
    ]);
    await put(dir, "src/features/zeta/i18n/de.json", "{}\n");
    await put(dir, "src/features/alpha/i18n/de.json", "{}\n");

    await remove(options(dir, "demo"));

    expect(logged()).toContain(
      "Removed generated locale files of demo:\n  src/features/alpha/i18n/de.json\n  src/features/zeta/i18n/de.json",
    );
  });
});
