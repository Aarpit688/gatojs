import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import {
  LOCALE_CODE,
  localeCodeProblem,
  localeIdentifier,
} from "../locale-code.js";

const SPEC_LOCALE_CODE = /^[a-z]{2,3}(-([A-Z]{2}|[0-9]{3}))?$/;
const IDENTIFIER = /^[A-Z][a-z]+([A-Z][a-z]+|[0-9]{3})?$/;

describe("localeCodeProblem", () => {
  it.each(["de", "pt-BR", "fil", "es-419", "en", "pl", "zh-TW"])(
    "accepts %s",
    (code) => {
      expect(localeCodeProblem(code)).toBeNull();
    },
  );

  it.each([
    ["EN", 'invalid locale "EN": use "en"'],
    ["PL", 'invalid locale "PL": use "pl"'],
    ["en_us", 'invalid locale "en_us": use "en-US"'],
    ["pt-br", 'invalid locale "pt-br": use "pt-BR"'],
    ["zh-tw", 'invalid locale "zh-tw": use "zh-TW"'],
    [
      "english",
      'invalid locale "english": use a language code like "en" or "pt-BR"',
    ],
    ["", 'invalid locale "": use a language code like "en" or "pt-BR"'],
    [
      "zh-Hant-TW",
      'invalid locale "zh-Hant-TW": use a language code like "en" or "pt-BR"',
    ],
    ["pl ", 'invalid locale "pl ": use a language code like "en" or "pt-BR"'],
    [
      "pt-br-x",
      'invalid locale "pt-br-x": use a language code like "en" or "pt-BR"',
    ],
  ])("rejects %j with %s", (code, problem) => {
    expect(localeCodeProblem(code)).toBe(problem);
  });

  test.prop([fc.stringMatching(SPEC_LOCALE_CODE)])(
    "accepts every code of the documented rule",
    (code) => {
      expect(localeCodeProblem(code)).toBeNull();
    },
  );

  test.prop([fc.string().filter((value) => !SPEC_LOCALE_CODE.test(value))])(
    "rejects every string outside the documented rule, naming it",
    (value) => {
      expect(
        localeCodeProblem(value)?.startsWith(`invalid locale "${value}": use `),
      ).toBe(true);
    },
  );
});

describe("LOCALE_CODE", () => {
  it.each(["de", "pt-BR", "fil", "es-419"])("matches %s", (code) => {
    expect(LOCALE_CODE.test(code)).toBe(true);
  });

  it.each(["EN", "en_us", "pt-br", "english", "", "es-41", "pt-BRA", "e"])(
    "does not match %j",
    (code) => {
      expect(LOCALE_CODE.test(code)).toBe(false);
    },
  );
});

describe("localeIdentifier", () => {
  it.each([
    ["pl", "Pl"],
    ["en", "En"],
    ["fil", "Fil"],
    ["pt-BR", "PtBr"],
    ["zh-TW", "ZhTw"],
    ["es-419", "Es419"],
  ])("%s -> %s", (code, identifier) => {
    expect(localeIdentifier(code)).toBe(identifier);
  });

  test.prop([fc.stringMatching(SPEC_LOCALE_CODE)])(
    "turns every valid code into a capitalized identifier without a hyphen",
    (code) => {
      expect(localeIdentifier(code)).toMatch(IDENTIFIER);
    },
  );

  test.prop([
    fc.stringMatching(SPEC_LOCALE_CODE),
    fc.stringMatching(SPEC_LOCALE_CODE),
  ])("gives two different codes two different identifiers", (a, b) => {
    fc.pre(a !== b);
    expect(localeIdentifier(a)).not.toBe(localeIdentifier(b));
  });
});
