import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeKitRepo,
  makeTempDir,
  removeTempDirs,
} from "../../__tests__/helpers.js";
import { create } from "../../commands/create.js";
import type { CreateOptions } from "../../commands/create.js";
import type { Prompter, SelectChoice } from "../../process/prompter.js";
import type { Runner } from "../../process/runner.js";

// WHY: create assembles a project from a git fixture and runs generate; a loaded runner passes the default 5 s.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const run = promisify(execFile);

const KIT_CORE_EN = '{\n  "common": {\n    "save": "Save"\n  }\n}\n';
const KIT_CORE_PL = '{\n  "common": {\n    "save": "Zapisz"\n  }\n}\n';
const KIT_AUTH_EN = '{\n  "sign-in-title": "Sign in"\n}\n';
const KIT_AUTH_PL = '{\n  "sign-in-title": "Zaloguj się"\n}\n';
const KIT_CORE_DE = '{\n  "common": {\n    "save": "Speichern"\n  }\n}\n';

const LANGUAGES = "Languages";
const OTHER_CODES = "Other language codes (comma separated, empty = none)";
const DEFAULT_LANGUAGE = "Default language";

let kit: string;
let tmp: string;
let runner: ReturnType<typeof vi.fn<Runner>>;

type Script = {
  modules?: string[];
  languages?: string[];
  other?: string;
  defaultLanguage?: string;
};

type Asked = { question: string; choices?: SelectChoice[] };

function localePrompter(script: Script) {
  const asked: Asked[] = [];
  const prompter = {
    select: async (question: string, choices: SelectChoice[]) => {
      asked.push({ question, choices });
      if (question === "Modules") return script.modules ?? [];
      if (question === LANGUAGES) return script.languages ?? ["en"];
      if (question.startsWith(DEFAULT_LANGUAGE)) {
        return [script.defaultLanguage ?? ""];
      }
      throw new Error(`unexpected select: ${question}`);
    },
    choose: async (question: string, choices: SelectChoice[]) => {
      asked.push({ question, choices });
      if (question.startsWith(DEFAULT_LANGUAGE)) {
        return script.defaultLanguage ?? "";
      }
      throw new Error(`unexpected choice: ${question}`);
    },
    ask: async (question: string, fallback: string) => {
      asked.push({ question });
      if (question === OTHER_CODES) return script.other ?? "";
      if (question.startsWith(DEFAULT_LANGUAGE)) {
        return script.defaultLanguage ?? fallback;
      }
      return fallback;
    },
    confirm: async (question: string, fallback: boolean) => {
      asked.push({ question });
      return fallback;
    },
  } as Prompter;
  return { prompter, asked };
}

function questionsOf(asked: Asked[]): string[] {
  return asked.map(({ question }) =>
    question.startsWith(DEFAULT_LANGUAGE) ? DEFAULT_LANGUAGE : question,
  );
}

function opts(overrides: Partial<CreateOptions> = {}): CreateOptions {
  return {
    target: join(tmp, "acme-shop"),
    kitDir: kit,
    modules: [],
    locales: null,
    defaultLocale: null,
    title: null,
    adminEmail: null,
    yes: true,
    setup: false,
    install: false,
    git: false,
    cliSource: null,
    cliDependency: null,
    runner,
    prompter: localePrompter({}).prompter,
    log: () => {},
    ...overrides,
  };
}

async function read(dir: string, path: string): Promise<string> {
  return readFile(join(dir, path), "utf8");
}

async function stateOf(dir: string): Promise<{
  locales: unknown;
  defaultLocale: unknown;
  modules: Record<string, { files: Record<string, string> }>;
}> {
  return JSON.parse(await read(dir, ".gato/state.json"));
}

async function putInKit(path: string, content: string): Promise<void> {
  await mkdir(dirname(join(kit, path)), { recursive: true });
  await writeFile(join(kit, path), content);
  await run("git", ["-C", kit, "add", "-A"]);
}

beforeEach(async () => {
  kit = await makeKitRepo("source");
  await putInKit("src/features/auth/i18n/en.json", KIT_AUTH_EN);
  await putInKit("src/features/auth/i18n/pl.json", KIT_AUTH_PL);
  tmp = await makeTempDir();
  runner = vi.fn<Runner>(async () => {});
});

afterEach(async () => {
  await removeTempDirs();
});

describe("gato create --yes: locales and default locale", () => {
  it("without --locales creates an English-only project with default en", async () => {
    const dir = join(tmp, "acme-shop");

    await create(opts({ target: dir }));

    const state = await stateOf(dir);
    expect([state.locales, state.defaultLocale]).toEqual([["en"], "en"]);
    const generated = await read(dir, "src/i18n/locales.generated.ts");
    expect(generated).toContain('export const locales = ["en"] as const;');
    expect(generated).toContain('export const defaultLocale = "en";');
  });

  it("--locales pl,en makes pl the default", async () => {
    const dir = join(tmp, "acme-shop");

    await create(opts({ target: dir, locales: ["pl", "en"] }));

    const state = await stateOf(dir);
    expect([state.locales, state.defaultLocale]).toEqual([["pl", "en"], "pl"]);
  });

  it("--locales en,pl makes en the default, not pl", async () => {
    const dir = join(tmp, "acme-shop");

    await create(opts({ target: dir, locales: ["en", "pl"] }));

    const state = await stateOf(dir);
    expect([state.locales, state.defaultLocale]).toEqual([["en", "pl"], "en"]);
    expect(await read(dir, "src/i18n/locales.generated.ts")).toContain(
      'export const defaultLocale = "en";',
    );
  });

  it("--locales en,pl --default-locale pl keeps the order and sets pl", async () => {
    const dir = join(tmp, "acme-shop");

    await create(
      opts({ target: dir, locales: ["en", "pl"], defaultLocale: "pl" }),
    );

    const state = await stateOf(dir);
    expect([state.locales, state.defaultLocale]).toEqual([["en", "pl"], "pl"]);
  });

  it("--locales de,en --default-locale de copies the English messages for de into core and features", async () => {
    const dir = join(tmp, "acme-shop");

    await create(
      opts({ target: dir, locales: ["de", "en"], defaultLocale: "de" }),
    );

    const state = await stateOf(dir);
    expect([state.locales, state.defaultLocale]).toEqual([["de", "en"], "de"]);
    expect(await read(dir, "src/app/messages/de.json")).toBe(KIT_CORE_EN);
    expect(await read(dir, "src/features/auth/i18n/de.json")).toBe(KIT_AUTH_EN);
    const generated = await read(dir, "src/i18n/locales.generated.ts");
    expect(generated).toContain(
      'export const locales = ["de", "en"] as const;',
    );
    expect(generated).toContain('export const defaultLocale = "de";');
  });

  it("files scaffolded for an unshipped locale belong to the project, not to GatoJS", async () => {
    const dir = join(tmp, "acme-shop");

    await create(
      opts({ target: dir, locales: ["de", "en"], defaultLocale: "de" }),
    );

    const coreFiles = (await stateOf(dir)).modules["core"]?.files ?? {};
    expect(coreFiles["src/app/messages/en.json"]).toMatch(/^[0-9a-f]{64}$/);
    expect("src/app/messages/de.json" in coreFiles).toBe(false);
    expect("src/features/auth/i18n/de.json" in coreFiles).toBe(false);
  });

  it("a region code like pt-BR is scaffolded under its own file name", async () => {
    const dir = join(tmp, "acme-shop");

    await create(opts({ target: dir, locales: ["pt-BR"] }));

    const state = await stateOf(dir);
    expect([state.locales, state.defaultLocale]).toEqual([["pt-BR"], "pt-BR"]);
    expect(await read(dir, "src/app/messages/pt-BR.json")).toBe(KIT_CORE_EN);
  });

  it("shipped locales keep the GatoJS translations and get no copies for other codes", async () => {
    const dir = join(tmp, "acme-shop");

    await create(opts({ target: dir, locales: ["pl", "en"] }));

    expect(await read(dir, "src/app/messages/pl.json")).toBe(KIT_CORE_PL);
    expect(await read(dir, "src/features/auth/i18n/pl.json")).toBe(KIT_AUTH_PL);
    expect(existsSync(join(dir, "src/app/messages/de.json"))).toBe(false);
  });

  it("a locale the source ships is copied from GatoJS, not scaffolded from English", async () => {
    await putInKit("src/app/messages/de.json", KIT_CORE_DE);
    const dir = join(tmp, "acme-shop");

    await create(
      opts({ target: dir, locales: ["de", "en"], defaultLocale: "de" }),
    );

    expect(await read(dir, "src/app/messages/de.json")).toBe(KIT_CORE_DE);
  });

  it("--default-locale outside --locales is rejected before anything is written", async () => {
    const dir = join(tmp, "acme-shop");

    await expect(
      create(opts({ target: dir, locales: ["de"], defaultLocale: "en" })),
    ).rejects.toThrow('default locale "en" is not in locales: de');
    expect(existsSync(dir)).toBe(false);
    expect(runner).not.toHaveBeenCalled();
  });

  it("--default-locale pl with the English-only default is rejected", async () => {
    const dir = join(tmp, "acme-shop");

    await expect(
      create(opts({ target: dir, defaultLocale: "pl" })),
    ).rejects.toThrow('default locale "pl" is not in locales: en');
    expect(existsSync(dir)).toBe(false);
  });

  it("a scaffold that cannot find the English source fails and leaves no project behind", async () => {
    await run("git", ["-C", kit, "rm", "-qf", "src/app/messages/en.json"]);
    const dir = join(tmp, "acme-shop");

    await expect(
      create(opts({ target: dir, locales: ["de", "pl"], defaultLocale: "pl" })),
    ).rejects.toThrow("src/app/messages/en.json");
    expect(existsSync(dir)).toBe(false);
  });
});

describe("gato create wizard: language questions", () => {
  it("offers the locales the source ships, with only en preselected", async () => {
    await putInKit("src/app/messages/de.json", KIT_CORE_DE);
    const { prompter, asked } = localePrompter({});

    await create(opts({ yes: false, modules: null, prompter }));

    const languages = asked.find(({ question }) => question === LANGUAGES);
    const offered = (languages?.choices ?? []).map((choice) => [
      choice.value,
      choice.checked === true,
    ]);
    expect([...offered].sort()).toEqual([
      ["de", false],
      ["en", true],
      ["pl", false],
    ]);
  });

  it("asks languages, other codes and the default after modules and before the name", async () => {
    const { prompter, asked } = localePrompter({
      languages: ["en", "pl"],
      defaultLanguage: "pl",
    });

    await create(opts({ yes: false, modules: null, prompter }));

    expect(questionsOf(asked)).toEqual([
      "Modules",
      LANGUAGES,
      OTHER_CODES,
      DEFAULT_LANGUAGE,
      "Display name",
      "Admin email (empty = skip)",
    ]);
  });

  it("languages en and pl, other cs and default pl give en, pl, cs with default pl and a cs copy of English", async () => {
    const dir = join(tmp, "acme-shop");
    const { prompter } = localePrompter({
      languages: ["en", "pl"],
      other: "cs",
      defaultLanguage: "pl",
    });

    await create(opts({ target: dir, yes: false, prompter }));

    const state = await stateOf(dir);
    expect([state.locales, state.defaultLocale]).toEqual([
      ["en", "pl", "cs"],
      "pl",
    ]);
    expect(await read(dir, "src/app/messages/cs.json")).toBe(KIT_CORE_EN);
  });

  it("other codes are trimmed and appended after the chosen languages", async () => {
    const dir = join(tmp, "acme-shop");
    const { prompter } = localePrompter({
      languages: ["en"],
      other: " de , pt-BR ",
      defaultLanguage: "de",
    });

    await create(opts({ target: dir, yes: false, prompter }));

    const state = await stateOf(dir);
    expect([state.locales, state.defaultLocale]).toEqual([
      ["en", "de", "pt-BR"],
      "de",
    ]);
  });

  it("one chosen language skips the default question and becomes the default", async () => {
    const dir = join(tmp, "acme-shop");
    const { prompter, asked } = localePrompter({ languages: ["pl"] });

    await create(opts({ target: dir, yes: false, prompter }));

    expect(questionsOf(asked)).not.toContain(DEFAULT_LANGUAGE);
    const state = await stateOf(dir);
    expect([state.locales, state.defaultLocale]).toEqual([["pl"], "pl"]);
  });

  it("no shipped language and one other code makes that code the only locale and the default", async () => {
    const dir = join(tmp, "acme-shop");
    const { prompter, asked } = localePrompter({ languages: [], other: "de" });

    await create(opts({ target: dir, yes: false, prompter }));

    expect(questionsOf(asked)).not.toContain(DEFAULT_LANGUAGE);
    const state = await stateOf(dir);
    expect([state.locales, state.defaultLocale]).toEqual([["de"], "de"]);
    expect(await read(dir, "src/app/messages/de.json")).toBe(KIT_CORE_EN);
  });

  it("--default-locale given with the wizard skips the default question", async () => {
    const dir = join(tmp, "acme-shop");
    const { prompter, asked } = localePrompter({ languages: ["en", "pl"] });

    await create(
      opts({ target: dir, yes: false, defaultLocale: "pl", prompter }),
    );

    expect(questionsOf(asked)).not.toContain(DEFAULT_LANGUAGE);
    expect((await stateOf(dir)).defaultLocale).toBe("pl");
  });

  it("--locales given with the wizard skips the language and other code questions", async () => {
    const { prompter, asked } = localePrompter({});

    await create(
      opts({
        yes: false,
        locales: ["de", "en"],
        defaultLocale: "de",
        prompter,
      }),
    );

    expect(questionsOf(asked)).not.toContain(LANGUAGES);
    expect(questionsOf(asked)).not.toContain(OTHER_CODES);
  });

  it("an invalid other code is rejected with the canonical form and nothing is written", async () => {
    const dir = join(tmp, "acme-shop");
    const { prompter } = localePrompter({ languages: ["en"], other: "en_us" });

    await expect(
      create(opts({ target: dir, yes: false, prompter })),
    ).rejects.toThrow('invalid locale "en_us": use "en-US"');
    expect(existsSync(dir)).toBe(false);
    expect(runner).not.toHaveBeenCalled();
  });

  it("no language at all is rejected as empty locales", async () => {
    const dir = join(tmp, "acme-shop");
    const { prompter } = localePrompter({ languages: [], other: "" });

    await expect(
      create(opts({ target: dir, yes: false, prompter })),
    ).rejects.toThrow("locales must not be empty");
    expect(existsSync(dir)).toBe(false);
  });

  it("an other code repeating a chosen language is rejected as a duplicate", async () => {
    const dir = join(tmp, "acme-shop");
    const { prompter } = localePrompter({ languages: ["pl"], other: "pl" });

    await expect(
      create(opts({ target: dir, yes: false, prompter })),
    ).rejects.toThrow("locales must not contain duplicates");
    expect(existsSync(dir)).toBe(false);
  });

  it("a prompter without choose takes the first select answer as the default language", async () => {
    const dir = join(tmp, "acme-shop");
    const prompter = {
      select: async (question: string) => {
        if (question === LANGUAGES) return ["en", "pl"];
        if (question.startsWith(DEFAULT_LANGUAGE)) return ["pl", "en"];
        return [];
      },
      ask: async (_question: string, fallback: string) => fallback,
      confirm: async (_question: string, fallback: boolean) => fallback,
    } as Prompter;

    await create(opts({ target: dir, yes: false, prompter }));

    const state = await stateOf(dir);
    expect([state.locales, state.defaultLocale]).toEqual([["en", "pl"], "pl"]);
  });

  it("a prompter with choose uses its answer even when select would answer differently", async () => {
    const dir = join(tmp, "acme-shop");
    const prompter = {
      select: async (question: string) => {
        if (question === LANGUAGES) return ["en", "pl"];
        return ["en"];
      },
      choose: async () => "pl",
      ask: async (_question: string, fallback: string) => fallback,
      confirm: async (_question: string, fallback: boolean) => fallback,
    } as Prompter;

    await create(opts({ target: dir, yes: false, prompter }));

    expect((await stateOf(dir)).defaultLocale).toBe("pl");
  });

  it("a default outside two locales names both of them", async () => {
    const dir = join(tmp, "acme-shop");

    await expect(
      create(opts({ target: dir, locales: ["de", "pl"], defaultLocale: "en" })),
    ).rejects.toThrow(
      new Error('default locale "en" is not in locales: de, pl'),
    );
  });
});
