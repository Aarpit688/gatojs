import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  fillLocale,
  isShippedLocale,
  localeMessageFiles,
  type FillState,
} from "../files.js";
import { put, read } from "./locale-project.js";

const SHIPPED_AUDIT_DE = `{
  "title": "Protokoll"
}
`;

const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

function manifest(name: string, files: string[]) {
  return {
    name,
    version: "1.0.0",
    description: name,
    requires: [],
    files,
    dependencies: {},
    devDependencies: {},
    env: [],
    schemaRelations: [],
    compose: null,
    selfhostCompose: null,
    ciSteps: null,
    workspaces: [],
    scripts: {},
    verify: null,
  };
}

function pathListState(): FillState {
  return {
    locales: ["de", "en"],
    projectModules: {},
    modules: {
      core: {
        manifest: manifest("core", ["src/app/**"]),
        files: ["src/app/messages/en.json", "src/app/messages/pl.json"],
      },
      "audit-logs": {
        manifest: manifest("audit-logs", ["src/features/audit-logs/**"]),
        files: [
          "src/features/audit-logs/i18n/en.json",
          "src/features/audit-logs/i18n/de.json",
        ],
      },
    },
  };
}

async function project(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "gato-path-list-"));
  dirs.push(dir);
  await put(dir, "src/app/messages/en.json", '{\n  "save": "Save"\n}\n');
  await put(dir, "src/app/messages/pl.json", '{\n  "save": "Zapisz"\n}\n');
  await put(dir, "src/app/messages/de.json", '{\n  "save": "Speichern"\n}\n');
  await put(
    dir,
    "src/features/audit-logs/i18n/en.json",
    '{\n  "title": "Audit log",\n  "actor": "Actor"\n}\n',
  );
  await put(dir, "src/features/audit-logs/i18n/de.json", SHIPPED_AUDIT_DE);
  return dir;
}

describe("module files given as a path list", () => {
  it("mark a listed de.json as shipped", async () => {
    const dir = await project();

    expect(await localeMessageFiles(dir, pathListState(), "de")).toEqual([
      {
        path: "src/app/messages/de.json",
        source: "src/app/messages/en.json",
        shipped: false,
      },
      {
        path: "src/features/audit-logs/i18n/de.json",
        source: "src/features/audit-logs/i18n/en.json",
        shipped: true,
      },
    ]);
  });

  it("keep fill away from a listed de.json even when it misses keys", async () => {
    const dir = await project();

    expect(await fillLocale(dir, pathListState(), "de")).toEqual([]);

    expect(await read(dir, "src/features/audit-logs/i18n/de.json")).toBe(
      SHIPPED_AUDIT_DE,
    );
  });

  it("make a locale with a listed core file shipped", () => {
    expect(isShippedLocale(pathListState(), "pl")).toBe(true);
    expect(isShippedLocale(pathListState(), "de")).toBe(false);
  });
});
