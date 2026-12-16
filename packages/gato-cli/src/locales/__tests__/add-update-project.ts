import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { writeKitModule } from "../../__tests__/helpers.js";

const exec = promisify(execFile);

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
export const CORE_DE = `{
  "common": {
    "save": "Speichern",
    "cancel": "Abbrechen"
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
export const AUTH_DE = `{
  "sign-in-title": "Anmelden",
  "sign-in-description": "Melden Sie sich an"
}
`;
export const AUTH_EN_WITH_NEW_KEY = `{
  "sign-in-title": "Sign in",
  "sign-in-description": "Sign in to your account",
  "new-key": "New key"
}
`;
export const AUDIT_EN = `{
  "title": "Audit log",
  "filters": {
    "actor": "Actor",
    "action": "Action"
  }
}
`;
export const AUDIT_PL = `{
  "title": "Dziennik zdarzeń",
  "filters": {
    "actor": "Wykonawca",
    "action": "Akcja"
  }
}
`;
export const DEMO_EN = `{
  "title": "Demo"
}
`;
export const NOTES_EN = `{
  "title": "Notes"
}
`;

export const CORE_EN_PATH = "src/app/messages/en.json";
export const CORE_PL_PATH = "src/app/messages/pl.json";
export const CORE_DE_PATH = "src/app/messages/de.json";
export const AUTH_EN_PATH = "src/features/auth/i18n/en.json";
export const AUTH_PL_PATH = "src/features/auth/i18n/pl.json";
export const AUTH_DE_PATH = "src/features/auth/i18n/de.json";
export const AUDIT_EN_PATH = "src/features/audit-logs/i18n/en.json";
export const AUDIT_PL_PATH = "src/features/audit-logs/i18n/pl.json";
export const AUDIT_DE_PATH = "src/features/audit-logs/i18n/de.json";
export const DEMO_EN_PATH = "src/features/demo/i18n/en.json";
export const DEMO_DE_PATH = "src/features/demo/i18n/de.json";
export const NOTES_EN_PATH = "src/features/notes/i18n/en.json";
export const NOTES_PL_PATH = "src/features/notes/i18n/pl.json";

export async function put(
  root: string,
  path: string,
  content: string,
): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), content);
}

export async function read(root: string, path: string): Promise<string> {
  return readFile(join(root, path), "utf8");
}

export async function readOrNull(
  root: string,
  path: string,
): Promise<string | null> {
  return readFile(join(root, path), "utf8").catch(() => null);
}

async function editJson(
  root: string,
  path: string,
  edit: (json: Record<string, unknown>) => void,
): Promise<void> {
  const json = JSON.parse(await read(root, path)) as Record<string, unknown>;
  edit(json);
  await writeFile(join(root, path), `${JSON.stringify(json, null, 2)}\n`);
}

export async function seedLocaleKit(kitDir: string): Promise<void> {
  await editJson(kitDir, "gato/modules/core.json", (json) => {
    json.files = [...(json.files as string[]), "src/app/**"];
  });
  await put(kitDir, CORE_EN_PATH, CORE_EN);
  await put(kitDir, CORE_PL_PATH, CORE_PL);
  await put(kitDir, AUTH_EN_PATH, AUTH_EN);
  await put(kitDir, AUTH_PL_PATH, AUTH_PL);
  await writeKitModule(kitDir, {
    name: "audit-logs",
    version: "0.1.0",
    files: {
      "src/features/audit-logs/module.ts":
        'export default { key: "audit-logs" };\n',
      [AUDIT_EN_PATH]: AUDIT_EN,
      [AUDIT_PL_PATH]: AUDIT_PL,
    },
  });
}

export async function setProjectLocales(
  dir: string,
  locales: string[],
  defaultLocale: string,
): Promise<void> {
  await editJson(dir, STATE_PATH, (json) => {
    json.locales = locales;
    json.defaultLocale = defaultLocale;
  });
}

export async function useGermanLocale(dir: string): Promise<void> {
  await setProjectLocales(dir, ["de", "en"], "de");
  await put(dir, CORE_DE_PATH, CORE_DE);
  await put(dir, AUTH_DE_PATH, AUTH_DE);
}

export async function addEnglishOnlyProjectModule(dir: string): Promise<void> {
  await put(
    dir,
    "src/features/notes/module.ts",
    'export default { key: "notes" };\n',
  );
  await put(dir, NOTES_EN_PATH, NOTES_EN);
  await editJson(dir, STATE_PATH, (json) => {
    json.projectModules = {
      notes: {
        manifest: {
          name: "notes",
          version: "1.0.0",
          description: "notes",
          files: ["src/features/notes/**"],
        },
      },
    };
  });
}

export async function commitAll(dir: string): Promise<void> {
  await exec("git", ["-C", dir, "add", "-A"]);
  await exec("git", ["-C", dir, "commit", "-q", "--no-verify", "-m", "setup"]);
}
