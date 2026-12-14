import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { CORE_ENV_NAMES, parseEnv } from "../index";

const validCore = {
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/wa",
  BETTER_AUTH_SECRET: "s".repeat(32),
  APP_URL: "http://localhost:3000",
  EMAIL_FROM: "Gato Project <noreply@example.com>",
};

function parseBytes(value: string | undefined) {
  const source =
    value === undefined
      ? { ...validCore }
      : { ...validCore, MAIL_MAX_MESSAGE_BYTES: value };
  return parseEnv(source, []).MAIL_MAX_MESSAGE_BYTES;
}

describe("MAIL_MAX_MESSAGE_BYTES", () => {
  it("defaults to 10485760 when unset", () => {
    expect(parseBytes(undefined)).toBe(10485760);
  });

  it.each(["", " ", "   "])("defaults to 10485760 when blank (%j)", (value) => {
    expect(parseBytes(value)).toBe(10485760);
  });

  it.each([
    ["1", 1],
    ["2", 2],
    ["10000", 10000],
    ["10485760", 10485760],
    ["41943039", 41943039],
    ["41943040", 41943040],
  ])("accepts %j as the number %i", (value, expected) => {
    expect(parseBytes(value)).toBe(expected);
  });

  it.each([
    "0",
    "-1",
    "41943041",
    "52428800",
    "99999999999",
    "abc",
    "1.5",
    "10MB",
    "NaN",
  ])("rejects %j and names the variable", (value) => {
    expect(() => parseBytes(value)).toThrow(/MAIL_MAX_MESSAGE_BYTES/);
  });

  it("is a core variable name", () => {
    expect(CORE_ENV_NAMES).toContain("MAIL_MAX_MESSAGE_BYTES");
  });

  test.prop([fc.integer({ min: 1, max: 41943040 })])(
    "every integer from 1 to 41943040 parses to itself",
    (bytes) => {
      expect(parseBytes(String(bytes))).toBe(bytes);
    },
  );

  test.prop([fc.integer({ min: 41943041, max: 2 ** 40 })])(
    "every integer above 41943040 is rejected",
    (bytes) => {
      expect(() => parseBytes(String(bytes))).toThrow(/MAIL_MAX_MESSAGE_BYTES/);
    },
  );
});
