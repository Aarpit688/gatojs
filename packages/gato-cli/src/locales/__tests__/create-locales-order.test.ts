import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeKitRepo,
  makeTempDir,
  removeTempDirs,
} from "../../__tests__/helpers.js";
import { create } from "../../commands/create.js";
import type { Prompter, SelectChoice } from "../../process/prompter.js";

// WHY: macOS lists a directory in name order, so the listing is reversed to prove create sorts the offered locales itself.
vi.mock("node:fs/promises", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...original,
    readdir: (async (...args: Parameters<typeof original.readdir>) => {
      const entries = await original.readdir(...args);
      return String(args[0]).endsWith(join("src", "app", "messages"))
        ? [...entries].reverse()
        : entries;
    }) as typeof original.readdir,
  };
});

// WHY: create assembles a project from a git fixture and runs generate; a loaded runner passes the default 5 s.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const run = promisify(execFile);

let kit: string;
let tmp: string;

beforeEach(async () => {
  kit = await makeKitRepo("source");
  tmp = await makeTempDir();
});

afterEach(async () => {
  await removeTempDirs();
});

describe("gato create wizard: offered languages", () => {
  it("offers only the .json message files of the source, in code point order with en preselected", async () => {
    await writeFile(
      join(kit, "src/app/messages/de.json"),
      '{\n  "common": {\n    "save": "Speichern"\n  }\n}\n',
    );
    await writeFile(join(kit, "src/app/messages/README.md"), "# Messages\n");
    await run("git", ["-C", kit, "add", "-A"]);
    const offered: SelectChoice[][] = [];
    const prompter = {
      select: async (question: string, choices: SelectChoice[]) => {
        if (question === "Languages") {
          offered.push(choices);
          return ["en"];
        }
        return [];
      },
      ask: async (_question: string, fallback: string) => fallback,
      confirm: async (_question: string, fallback: boolean) => fallback,
    } as Prompter;

    await create({
      target: join(tmp, "acme-shop"),
      kitDir: kit,
      modules: [],
      locales: null,
      defaultLocale: null,
      title: null,
      adminEmail: null,
      yes: false,
      setup: false,
      install: false,
      git: false,
      runner: async () => {},
      prompter,
      log: () => {},
    });

    expect(offered).toEqual([
      [
        { value: "de", label: "de", checked: false },
        { value: "en", label: "en", checked: true },
        { value: "pl", label: "pl", checked: false },
      ],
    ]);
  });
});
