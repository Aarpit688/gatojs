import { access } from "node:fs/promises";
import { join } from "node:path";
import type { GatoState } from "../manifest/schema.js";
import {
  applyLocaleFill,
  isShippedLocale,
  planLocaleFill,
  type PlannedWrite,
  type SourceOverrides,
} from "./files.js";

const SOURCE_LOCALE = "en";
const CORE_SOURCE_PATH = "src/app/messages/en.json";

async function hasEnglishSource(
  projectDir: string,
  overrides: SourceOverrides | undefined,
): Promise<boolean> {
  if (overrides?.has(CORE_SOURCE_PATH)) {
    return true;
  }
  return access(join(projectDir, CORE_SOURCE_PATH)).then(
    () => true,
    () => false,
  );
}

export async function planProjectFill(
  projectDir: string,
  state: GatoState,
  overrides?: SourceOverrides,
): Promise<PlannedWrite[]> {
  const planned: PlannedWrite[] = [];
  if (!(await hasEnglishSource(projectDir, overrides))) {
    return planned;
  }
  for (const locale of state.locales) {
    if (locale === SOURCE_LOCALE || isShippedLocale(state, locale)) {
      continue;
    }
    planned.push(
      ...(await planLocaleFill(projectDir, state, locale, overrides)),
    );
  }
  return planned;
}

export async function fillProjectLocales(
  projectDir: string,
  state: GatoState,
): Promise<string[]> {
  return applyLocaleFill(projectDir, await planProjectFill(projectDir, state));
}

export async function previewProjectFill(
  projectDir: string,
  state: GatoState,
  overrides: SourceOverrides,
): Promise<string[]> {
  const planned = await planProjectFill(projectDir, state, overrides);
  return planned.map(({ report }) =>
    report
      .replace(/^filled /, "would fill ")
      .replace(/^created /, "would create "),
  );
}

export function filledReport(lines: readonly string[]): string[] {
  return lines.length === 0
    ? []
    : ["Filled from English:", ...lines.map((line) => `  ${line}`)];
}
