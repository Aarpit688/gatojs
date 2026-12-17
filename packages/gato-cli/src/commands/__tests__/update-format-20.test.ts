import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createProjectFromTag,
  makeTaggedKit,
  makeTempDir,
  removeTempDirs,
} from "../../__tests__/helpers.js";
import { cloneSourceVersion } from "../../source/fetch.js";
import { spawnRunner } from "../../process/runner.js";
import { update } from "../update.js";

vi.setConfig({ testTimeout: 30_000 });

const git = promisify(execFile);

afterEach(async () => {
  await removeTempDirs();
});

const SEEDS: Record<string, string> = {
  "src/gato.config.ts": "export default {};\n",
  "src/gato.proxy.ts": "export const proxy = [];\n",
  "src/gato.next.ts": "export const next = {};\n",
  "src/gato.fonts.ts": "export const fonts = [];\n",
};

const CUSTOM_CONFIG = 'export default { app: { name: "Mine" } };\n';

async function editJson(
  dir: string,
  relative: string,
  edit: (json: Record<string, unknown>) => void,
): Promise<void> {
  const path = join(dir, relative);
  const json = JSON.parse(await readFile(path, "utf8")) as Record<
    string,
    unknown
  >;
  edit(json);
  await writeFile(path, `${JSON.stringify(json, null, 2)}\n`);
}

async function addSeedsToKit(kitDir: string): Promise<void> {
  await editJson(kitDir, "gato/gato.json", (json) => {
    json.gatoFormat = 20;
    json.seedFiles = Object.keys(SEEDS);
  });
  await editJson(kitDir, "gato/modules/core.json", (json) => {
    (json.files as string[]).push("src/gato.*.ts");
  });
  for (const [relative, content] of Object.entries(SEEDS)) {
    await mkdir(dirname(join(kitDir, relative)), { recursive: true });
    await writeFile(join(kitDir, relative), content);
  }
}

async function makeFormat19To20Kit(): Promise<string> {
  return makeTaggedKit(addSeedsToKit, async (dir) => {
    await editJson(dir, "gato/gato.json", (json) => {
      json.gatoFormat = 19;
    });
  });
}

async function cloneTag(kitDir: string, version: string): Promise<string> {
  return cloneSourceVersion({
    source: kitDir,
    version,
    runner: spawnRunner,
    tmpDir: await makeTempDir("gato-tag-"),
    name: "kit",
  });
}

async function updateTo020(kitDir: string, dir: string) {
  return update({
    projectDir: dir,
    version: "0.2.0",
    baseKitDir: await cloneTag(kitDir, "0.1.0"),
    targetKitDir: await cloneTag(kitDir, "0.2.0"),
    dryRun: false,
    install: false,
    runner: async () => {},
    log: () => {},
  });
}

describe("update across the gatoFormat 20 bump", () => {
  it("a project on gatoFormat 19 without src/gato.config.ts gets the four seed files and ends on 20", async () => {
    const kitDir = await makeFormat19To20Kit();
    const dir = await createProjectFromTag(kitDir, "app", []);

    const result = await updateTo020(kitDir, dir);

    expect(result).toEqual({ exitCode: 0 });
    expect(await readFile(join(dir, "src/gato.config.ts"), "utf8")).toBe(
      "export default {};\n",
    );
    expect(await readFile(join(dir, "src/gato.proxy.ts"), "utf8")).toBe(
      "export const proxy = [];\n",
    );
    expect(await readFile(join(dir, "src/gato.next.ts"), "utf8")).toBe(
      "export const next = {};\n",
    );
    expect(await readFile(join(dir, "src/gato.fonts.ts"), "utf8")).toBe(
      "export const fonts = [];\n",
    );
    const state = JSON.parse(
      await readFile(join(dir, ".gato/state.json"), "utf8"),
    ) as { gatoFormat: number };
    expect(state.gatoFormat).toBe(20);
  });

  it("a project that already has src/gato.config.ts keeps it byte for byte", async () => {
    const kitDir = await makeFormat19To20Kit();
    const dir = await createProjectFromTag(kitDir, "app", []);
    await mkdir(join(dir, "src"), { recursive: true });
    await writeFile(join(dir, "src/gato.config.ts"), CUSTOM_CONFIG);
    await git("git", ["-C", dir, "add", "-A"]);
    await git("git", [
      "-C",
      dir,
      "commit",
      "-q",
      "--no-verify",
      "-m",
      "own config",
    ]);

    const result = await updateTo020(kitDir, dir);

    expect(result).toEqual({ exitCode: 0 });
    expect(await readFile(join(dir, "src/gato.config.ts"), "utf8")).toBe(
      CUSTOM_CONFIG,
    );
  });
});
