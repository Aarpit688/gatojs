import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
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

async function setFormat(kitDir: string, gatoFormat: number): Promise<void> {
  const path = join(kitDir, "gato/gato.json");
  const json = JSON.parse(await readFile(path, "utf8")) as {
    gatoFormat: number;
  };
  json.gatoFormat = gatoFormat;
  await writeFile(path, `${JSON.stringify(json, null, 2)}\n`);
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

async function makeFormat18To19Kit(): Promise<string> {
  return makeTaggedKit(
    async (dir) => {
      await setFormat(dir, 19);
    },
    async (dir) => {
      await setFormat(dir, 18);
    },
  );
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

async function rawState(dir: string): Promise<Record<string, unknown>> {
  return JSON.parse(
    await readFile(join(dir, ".gato/state.json"), "utf8"),
  ) as Record<string, unknown>;
}

describe("update across the gatoFormat 19 bump", () => {
  it("a project on gatoFormat 18 updated to a format 19 source ends on 19", async () => {
    const kitDir = await makeFormat18To19Kit();
    const dir = await createProjectFromTag(kitDir, "app", []);

    const result = await updateTo020(kitDir, dir);

    expect(result).toEqual({ exitCode: 0 });
    expect((await rawState(dir)).gatoFormat).toBe(19);
  });

  it("a pl, en project state without defaultLocale gets defaultLocale pl written by the update", async () => {
    const kitDir = await makeFormat18To19Kit();
    const dir = await createProjectFromTag(kitDir, "app", []);
    const state = await rawState(dir);
    delete state.defaultLocale;
    state.locales = ["pl", "en"];
    await writeFile(
      join(dir, ".gato/state.json"),
      `${JSON.stringify(state, null, 2)}\n`,
    );
    await git("git", ["-C", dir, "add", "-A"]);
    await git("git", [
      "-C",
      dir,
      "commit",
      "-q",
      "--no-verify",
      "-m",
      "state of 0.114.0",
    ]);

    const result = await updateTo020(kitDir, dir);

    expect(result).toEqual({ exitCode: 0 });
    const after = await rawState(dir);
    expect(after.gatoFormat).toBe(19);
    expect(after.locales).toEqual(["pl", "en"]);
    expect(after.defaultLocale).toBe("pl");
  });
});
