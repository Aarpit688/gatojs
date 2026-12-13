import { describe, expect, it } from "vitest";
import { parseEnv } from "../index";

const validCore = {
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/wa",
  BETTER_AUTH_SECRET: "s".repeat(32),
  APP_URL: "http://localhost:3000",
  EMAIL_FROM: "Gato Project <noreply@example.com>",
};

function parseNotify(value: string | undefined) {
  const source =
    value === undefined
      ? { ...validCore }
      : { ...validCore, IMPERSONATION_NOTIFY: value };
  return parseEnv(source, []).IMPERSONATION_NOTIFY;
}

describe("IMPERSONATION_NOTIFY", () => {
  it("defaults to false when unset", () => {
    expect(parseNotify(undefined)).toBe(false);
  });

  it.each(["", " ", "   "])("defaults to false when blank (%j)", (value) => {
    expect(parseNotify(value)).toBe(false);
  });

  it.each([
    ["true", true],
    ["TRUE", true],
    [" true ", true],
    ["false", false],
    ["FALSE", false],
    [" false ", false],
  ])("parses %j as %s", (value, expected) => {
    expect(parseNotify(value)).toBe(expected);
  });

  it.each(["nope", "0", "1", "yes", "no", "off"])(
    "rejects %j and names the variable",
    (value) => {
      expect(() => parseNotify(value)).toThrow(/IMPERSONATION_NOTIFY/);
    },
  );
});
