import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { coreEnvSchema, parseEnv } from "../index";

const validCore = {
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/wa",
  BETTER_AUTH_SECRET: "s".repeat(32),
  APP_URL: "http://localhost:3000",
  EMAIL_FROM: "Gato Project <noreply@example.com>",
};

function parseSeconds(value: string | undefined) {
  const source =
    value === undefined
      ? { ...validCore }
      : { ...validCore, IMPERSONATION_SESSION_SECONDS: value };
  return parseEnv(source, []).IMPERSONATION_SESSION_SECONDS;
}

describe("IMPERSONATION_SESSION_SECONDS", () => {
  it("defaults to 1800 when unset", () => {
    expect(parseSeconds(undefined)).toBe(1800);
  });

  it.each(["", " ", "   "])("defaults to 1800 when blank (%j)", (value) => {
    expect(parseSeconds(value)).toBe(1800);
  });

  it.each([
    ["60", 60],
    ["61", 61],
    ["600", 600],
    ["1800", 1800],
    ["3600", 3600],
    ["28799", 28799],
    ["28800", 28800],
  ])("accepts %j as the number %i", (value, expected) => {
    expect(parseSeconds(value)).toBe(expected);
  });

  it.each(["59", "28801", "0", "-1", "-600", "abc", "1800.5", "60.5", "NaN"])(
    "rejects %j and names the variable",
    (value) => {
      expect(() => parseSeconds(value)).toThrow(
        /IMPERSONATION_SESSION_SECONDS/,
      );
    },
  );

  it("is part of the output of the core schema on its own", () => {
    expect(
      coreEnvSchema.parse({ ...validCore, IMPERSONATION_SESSION_SECONDS: "90" })
        .IMPERSONATION_SESSION_SECONDS,
    ).toBe(90);
  });

  test.prop([fc.integer({ min: 60, max: 28800 })])(
    "every integer from 60 to 28800 parses to itself",
    (seconds) => {
      expect(parseSeconds(String(seconds))).toBe(seconds);
    },
  );

  test.prop([
    fc.oneof(
      fc.integer({ min: -100000, max: 59 }),
      fc.integer({ min: 28801, max: 10000000 }),
    ),
  ])("every integer outside 60..28800 is refused", (seconds) => {
    expect(() => parseSeconds(String(seconds))).toThrow(
      /IMPERSONATION_SESSION_SECONDS/,
    );
  });
});
