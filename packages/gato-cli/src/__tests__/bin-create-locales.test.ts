import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { build } from "esbuild";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { makeKitRepo, makeTempDir, removeTempDirs } from "./helpers.js";

// WHY: the test bundles src/bin.ts once with esbuild and runs gato create with node; a loaded runner needs more than 5 s.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));

let bundle: string;
let kit: string;
let cwd: string;

type Outcome = { code: number; stdout: string; stderr: string };

async function gatoCreate(extra: string[]): Promise<Outcome> {
  const args = [
    bundle,
    "create",
    "app",
    "--yes",
    "--no-install",
    "--no-git",
    "--source",
    kit,
    ...extra,
  ];
  try {
    const { stdout, stderr } = await run("node", args, { cwd });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const failed = error as { code: number; stdout: string; stderr: string };
    return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr };
  }
}

async function stateOf(): Promise<{
  locales: unknown;
  defaultLocale: unknown;
}> {
  return JSON.parse(await readFile(join(cwd, "app/.gato/state.json"), "utf8"));
}

beforeAll(async () => {
  const outDir = await makeTempDir("gato-bin-create-locales-bundle-");
  bundle = join(outDir, "gato.mjs");
  await build({
    entryPoints: [join(here, "../bin.ts")],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    outfile: bundle,
    banner: {
      js: [
        'import { createRequire } from "node:module";',
        "const require = createRequire(import.meta.url);",
      ].join("\n"),
    },
    define: {
      __CLI_DISTRIBUTION__: JSON.stringify("npm"),
      __CLI_VERSION__: JSON.stringify("0.0.0-test"),
    },
    logLevel: "silent",
  });
  kit = await makeKitRepo("source");
});

beforeEach(async () => {
  cwd = await makeTempDir("gato-bin-create-locales-");
});

afterAll(async () => {
  await removeTempDirs();
});

describe("the bundled gato create command: locales", () => {
  it("--yes alone exits 0 with an English-only project", async () => {
    const outcome = await gatoCreate([]);

    expect(outcome.code).toBe(0);
    const state = await stateOf();
    expect([state.locales, state.defaultLocale]).toEqual([["en"], "en"]);
  });

  it("--locales de,en --default-locale de exits 0 and writes de as the default", async () => {
    const outcome = await gatoCreate([
      "--locales",
      "de,en",
      "--default-locale",
      "de",
    ]);

    expect(outcome.code).toBe(0);
    const state = await stateOf();
    expect([state.locales, state.defaultLocale]).toEqual([["de", "en"], "de"]);
    expect(
      await readFile(join(cwd, "app/src/app/messages/de.json"), "utf8"),
    ).toBe('{\n  "common": {\n    "save": "Save"\n  }\n}\n');
  });

  it("--locales de --default-locale en exits 1 naming the locales and creates nothing", async () => {
    const outcome = await gatoCreate([
      "--locales",
      "de",
      "--default-locale",
      "en",
    ]);

    expect(outcome.code).toBe(1);
    expect(outcome.stderr).toContain(
      'default locale "en" is not in locales: de',
    );
    expect(existsSync(join(cwd, "app"))).toBe(false);
  });

  it("--locales EN exits 1 with the canonical form", async () => {
    const outcome = await gatoCreate(["--locales", "EN"]);

    expect(outcome.code).toBe(1);
    expect(outcome.stderr).toContain('invalid locale "EN": use "en"');
    expect(existsSync(join(cwd, "app"))).toBe(false);
  });
});
