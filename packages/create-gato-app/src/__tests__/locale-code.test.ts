import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { LOCALE_CODE, localeCodeProblem } from "../args.js";

const SPEC_LOCALE_CODE = /^[a-z]{2,3}(-([A-Z]{2}|[0-9]{3}))?$/;
const isCanonical = (code: string) =>
  code !== "und" && Intl.getCanonicalLocales(code)[0] === code;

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
    ["BH", 'invalid locale "BH": use "bh"'],
    ["TW", 'invalid locale "TW": use "tw"'],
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
    [" pl", 'invalid locale " pl": use a language code like "en" or "pt-BR"'],
    ["x-pl", 'invalid locale "x-pl": use a language code like "en" or "pt-BR"'],
    [
      "1-pt-br",
      'invalid locale "1-pt-br": use a language code like "en" or "pt-BR"',
    ],
  ])("%j gives %s", (code, problem) => {
    expect(localeCodeProblem(code)).toBe(problem);
  });

  it.each([
    ["iw", 'invalid locale "iw": use "he"'],
    ["in", 'invalid locale "in": use "id"'],
    ["ji", 'invalid locale "ji": use "yi"'],
    ["mo", 'invalid locale "mo": use "ro"'],
    ["tl", 'invalid locale "tl": use "fil"'],
    ["en-UK", 'invalid locale "en-UK": use "en-GB"'],
    ["IW", 'invalid locale "IW": use "he"'],
    ["iw_il", 'invalid locale "iw_il": use "he-IL"'],
    ["und", 'invalid locale "und": use a language code like "en" or "pt-BR"'],
    ["sh", 'invalid locale "sh": use a language code like "en" or "pt-BR"'],
  ])("the non-canonical %j gives %s", (code, problem) => {
    expect(localeCodeProblem(code)).toBe(problem);
  });

  test.prop([
    fc.stringMatching(SPEC_LOCALE_CODE).filter((code) => !isCanonical(code)),
  ])(
    "every non-canonical code matching the spec pattern is rejected, naming it",
    (code) => {
      expect(
        localeCodeProblem(code)?.startsWith(`invalid locale "${code}": use `),
      ).toBe(true);
    },
  );

  test.prop([fc.stringMatching(SPEC_LOCALE_CODE).filter(isCanonical)])(
    "every canonical code matching the spec rule is valid",
    (code) => {
      expect(localeCodeProblem(code)).toBeNull();
    },
  );

  test.prop([fc.string().filter((value) => !SPEC_LOCALE_CODE.test(value))])(
    "every string outside the documented rule is rejected, naming it",
    (value) => {
      expect(
        localeCodeProblem(value)?.startsWith(`invalid locale "${value}": use `),
      ).toBe(true);
    },
  );

  test.prop([fc.stringMatching(SPEC_LOCALE_CODE).filter(isCanonical)])(
    "an upper-cased valid code points back to the valid code",
    (code) => {
      const upper = code.toUpperCase();
      expect(localeCodeProblem(upper)).toBe(
        `invalid locale "${upper}": use "${code}"`,
      );
    },
  );
});
