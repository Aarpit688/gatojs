import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MINIMAL_FIXTURE = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../generate/__tests__/fixtures/minimal",
);
const tmpDirs: string[] = [];

export const STATE_PATH = ".gato/state.json";

export const CORE_EN = `{
  "common": {
    "save": "Save",
    "cancel": "Cancel"
  }
}
`;
export const CORE_PL = `{
  "common": {
    "save": "Zapisz",
    "cancel": "Anuluj"
  }
}
`;
export const AUTH_EN = `{
  "sign-in-title": "Sign in",
  "sign-in-description": "Sign in to your account"
}
`;
export const AUTH_PL = `{
  "sign-in-title": "Zaloguj się",
  "sign-in-description": "Zaloguj się na swoje konto"
}
`;
export const DEMO_EN = `{
  "title": "Demo",
  "subtitle": "A demo module"
}
`;
export const DEMO_PL = `{
  "title": "Demo PL",
  "subtitle": "Moduł demonstracyjny"
}
`;
export const NOTES_EN = `{
  "title": "Notes"
}
`;
export const NOTES_PL = `{
  "title": "Notatki"
}
`;
export const DRAFTS_PL = `{
  "title": "Szkice"
}
`;

const SHIPPED_FILES: Record<string, string> = {
  "src/app/messages/en.json": CORE_EN,
  "src/app/messages/pl.json": CORE_PL,
  "src/features/auth/i18n/en.json": AUTH_EN,
  "src/features/auth/i18n/pl.json": AUTH_PL,
  "src/features/demo/i18n/en.json": DEMO_EN,
  "src/features/demo/i18n/pl.json": DEMO_PL,
};

const PROJECT_FILES: Record<string, string> = {
  "src/features/notes/module.ts": 'export default { key: "notes" };\n',
  "src/features/notes/i18n/en.json": NOTES_EN,
  "src/features/notes/i18n/pl.json": NOTES_PL,
  "src/features/drafts/module.ts": 'export default { key: "drafts" };\n',
  "src/features/drafts/i18n/pl.json": DRAFTS_PL,
};

function sha256(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

function manifest(name: string, files: string[]) {
  return { name, version: "1.0.0", description: name, files };
}

export async function put(
  dir: string,
  path: string,
  content: string,
): Promise<void> {
  await mkdir(dirname(join(dir, path)), { recursive: true });
  await writeFile(join(dir, path), content);
}

export async function read(dir: string, path: string): Promise<string> {
  return readFile(join(dir, path), "utf8");
}

export async function readJson(dir: string, path: string): Promise<unknown> {
  return JSON.parse(await read(dir, path));
}

export type LocaleProjectOptions = {
  locales?: string[];
  defaultLocale?: string;
  extraShipped?: Record<string, string>;
  hashes?: { core: Record<string, string>; demo: Record<string, string> };
};

export async function makeLocaleProject(
  options: LocaleProjectOptions = {},
): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "gato-locales-"));
  tmpDirs.push(dir);
  await cp(MINIMAL_FIXTURE, dir, { recursive: true });
  const shipped = { ...SHIPPED_FILES, ...options.extraShipped };
  for (const [path, content] of Object.entries({
    ...shipped,
    ...PROJECT_FILES,
  })) {
    await put(dir, path, content);
  }
  const coreFiles = Object.fromEntries(
    Object.entries(shipped)
      .filter(([path]) => !path.startsWith("src/features/demo/"))
      .map(([path, content]) => [path, sha256(content)]),
  );
  const demoFiles = Object.fromEntries(
    Object.entries(shipped)
      .filter(([path]) => path.startsWith("src/features/demo/"))
      .map(([path, content]) => [path, sha256(content)]),
  );
  const state = {
    gatoVersion: "0.0.0",
    gatoFormat: 13,
    locales: options.locales ?? ["pl", "en"],
    defaultLocale: options.defaultLocale ?? "pl",
    modules: {
      core: {
        version: "1.0.0",
        manifest: manifest("core", [
          "src/app/**",
          "src/features/auth/**",
          "src/features/missing/**",
        ]),
        files: options.hashes?.core ?? coreFiles,
      },
      demo: {
        version: "1.0.0",
        manifest: manifest("demo", ["src/features/demo/**"]),
        files: options.hashes?.demo ?? demoFiles,
      },
    },
    projectModules: {
      drafts: { manifest: manifest("drafts", ["src/features/drafts/**"]) },
      notes: { manifest: manifest("notes", ["src/features/notes/**"]) },
    },
  };
  await put(dir, STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
  return dir;
}

export async function removeLocaleProjects(): Promise<void> {
  await Promise.all(
    tmpDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
}
