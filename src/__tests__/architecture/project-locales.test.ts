// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fc, test } from "@fast-check/vitest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkI18nKeys } from "../../../scripts/lib/architecture/i18n-keys";
import { projectLocales } from "../../../scripts/lib/architecture/project-locales";

let root: string;

const writeJson = (relative: string, value: unknown) => {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
};

const writeState = (fields: Record<string, unknown>) => {
  writeJson(".gato/state.json", {
    gatoVersion: "0.114.0",
    gatoFormat: 18,
    project: { name: "Acme", slug: "acme" },
    ...fields,
    modules: {},
  });
};

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "project-locales-"));
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("projectLocales", () => {
  it("reads the locales and the default locale from the state", () => {
    writeState({ locales: ["de", "en"], defaultLocale: "de" });

    expect(projectLocales(root)).toEqual({
      locales: ["de", "en"],
      defaultLocale: "de",
    });
  });

  it("defaults to pl and en with pl as the default when the state has neither field", () => {
    writeState({});

    expect(projectLocales(root)).toEqual({
      locales: ["pl", "en"],
      defaultLocale: "pl",
    });
  });

  it("defaults to the only locale when pl is absent and no default is set", () => {
    writeState({ locales: ["en"] });

    expect(projectLocales(root)).toEqual({
      locales: ["en"],
      defaultLocale: "en",
    });
  });

  it("defaults to the first locale when pl is absent and no default is set", () => {
    writeState({ locales: ["en", "de"] });

    expect(projectLocales(root)).toEqual({
      locales: ["en", "de"],
      defaultLocale: "en",
    });
  });

  it("defaults to pl when it is listed but not first and no default is set", () => {
    writeState({ locales: ["en", "pl"] });

    expect(projectLocales(root)).toEqual({
      locales: ["en", "pl"],
      defaultLocale: "pl",
    });
  });

  it("keeps an explicit default even when pl is listed", () => {
    writeState({ locales: ["pl", "en"], defaultLocale: "en" });

    expect(projectLocales(root)).toEqual({
      locales: ["pl", "en"],
      defaultLocale: "en",
    });
  });

  test.prop([
    fc
      .uniqueArray(fc.stringMatching(/^[a-z]{2,3}(-[A-Z]{2})?$/), {
        minLength: 1,
        maxLength: 5,
      })
      .chain((locales) =>
        fc.record({
          locales: fc.constant(locales),
          defaultLocale: fc.constantFrom(...locales),
        }),
      ),
  ])(
    "returns any explicit locales and default from the state unchanged",
    ({ locales, defaultLocale }) => {
      writeState({ locales, defaultLocale });

      expect(projectLocales(root)).toEqual({ locales, defaultLocale });
    },
  );
});

describe("i18n parity on the project's locales", () => {
  it("passes a Polish-only project that has no en.json anywhere", () => {
    writeState({ locales: ["pl"] });
    writeJson("src/app/messages/pl.json", { common: { save: "Zapisz" } });
    writeJson("src/features/auth/i18n/pl.json", {
      "sign-in-title": "Logowanie",
    });

    expect(checkI18nKeys(root, projectLocales(root).locales)).toEqual([]);
  });

  it("reports a missing de.json for a project with pl and de", () => {
    writeState({ locales: ["pl", "de"] });
    writeJson("src/app/messages/pl.json", { common: { save: "Zapisz" } });
    writeJson("src/app/messages/en.json", { common: { save: "Save" } });

    expect(checkI18nKeys(root, projectLocales(root).locales)).toEqual([
      "src/app/messages/de.json: file missing",
    ]);
  });
});
