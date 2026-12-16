import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { LOCALE_CODE, localeCodeProblem } from "../args.js";

const SPEC_LOCALE_CODE = /^[a-z]{2,3}(-([A-Z]{2}|[0-9]{3}))?$/;

describe("LOCALE_CODE copied from gato-cli", () => {
  it("is the rule from the locales spec", () => {
    expect(LOCALE_CODE.source).toBe("^[a-z]{2,3}(-([A-Z]{2}|[0-9]{3}))?$");
    expect(LOCALE_CODE.flags).toBe("");
  });
});

describe("localeCodeProblem", () => {
  it.each(["de", "pt-BR", "fil", "es-419", "en", "pl", "zh-TW"])(
    "%s is valid",
    (code) => {
      expect(localeCodeProblem(code)).toBeNull();
    },
  );

  it.each([
    ["EN", 'invalid locale "EN": use "en"'],
    ["en_us", 'invalid locale "en_us": use "en-US"'],
    ["pt-br", 'invalid locale "pt-br": use "pt-BR"'],
    [
      "english",
      'invalid locale "english": use a language code like "en" or "pt-BR"',
    ],
    ["", 'invalid locale "": use a language code like "en" or "pt-BR"'],
    [
      "es-4190",
      'invalid locale "es-4190": use a language code like "en" or "pt-BR"',
    ],
    [
      "en-US-x",
      'invalid locale "en-US-x": use a language code like "en" or "pt-BR"',
    ],
  ])("%j gives %s", (code, problem) => {
    expect(localeCodeProblem(code)).toBe(problem);
  });

  test.prop([fc.stringMatching(SPEC_LOCALE_CODE)])(
    "every code matching the spec rule is valid",
    (code) => {
      expect(localeCodeProblem(code)).toBeNull();
    },
  );

  test.prop([fc.stringMatching(SPEC_LOCALE_CODE)])(
    "an upper-cased valid code points back to the valid code",
    (code) => {
      const upper = code.toUpperCase();
      expect(localeCodeProblem(upper)).toBe(
        `invalid locale "${upper}": use "${code}"`,
      );
    },
  );
});
