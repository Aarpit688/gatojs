import fs from "node:fs";
import path from "node:path";

const STATE_FILE = ".gato/state.json";
const DEFAULT_LOCALES = ["pl", "en"];
const PREFERRED_DEFAULT_LOCALE = "pl";

type ProjectLocales = { locales: string[]; defaultLocale: string };

type StateLocaleFields = { locales?: string[]; defaultLocale?: string };

function readStateLocaleFields(root: string): StateLocaleFields {
  return JSON.parse(
    fs.readFileSync(path.join(root, STATE_FILE), "utf8"),
  ) as StateLocaleFields;
}

function implicitDefaultLocale(locales: string[]): string {
  return locales.includes(PREFERRED_DEFAULT_LOCALE)
    ? PREFERRED_DEFAULT_LOCALE
    : locales[0];
}

export function projectLocales(root: string): ProjectLocales {
  const state = readStateLocaleFields(root);
  const locales = state.locales ?? [...DEFAULT_LOCALES];
  return {
    locales,
    defaultLocale: state.defaultLocale ?? implicitDefaultLocale(locales),
  };
}
