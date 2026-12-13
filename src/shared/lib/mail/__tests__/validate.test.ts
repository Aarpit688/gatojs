import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { hasHeaderBreak, isSingleAddress } from "@/shared/lib/mail/validate";

describe("isSingleAddress", () => {
  it.each([
    "ann@example.com",
    "ann.b+tag@sub.example.co.uk",
    "a@b.co",
    "a!b@x.com",
    "a#b@x.com",
    "a$b@x.com",
    "a%b@x.com",
    "a&b@x.com",
    "a'b@x.com",
    "a*b@x.com",
    "a/b@x.com",
    "a=b@x.com",
    "a?b@x.com",
    "a^b@x.com",
    "a_b@x.com",
    "a`b@x.com",
    "a{b@x.com",
    "a|b@x.com",
    "a}b@x.com",
    "a~b@x.com",
    "a-b@x.com",
  ])("accepts %s", (value) => {
    expect(isSingleAddress(value)).toBe(true);
  });

  it.each([
    "",
    "not-an-address",
    "@example.com",
    "ann@",
    "ann@example.com\r\nBcc: evil@example.com",
    "ann@example.com\nBcc: evil@example.com",
    "ann@example.com\rx",
    "a@example.com, b@example.com",
    "Ann <ann@example.com>",
    "ann @example.com",
    " ann@example.com",
    "ann@example.com ",
    "ann@exa mple.com",
    "foo:bar@x.com",
    ":foo@x.com",
    "foo:@x.com",
    "a\0b@x.com",
    "\0a@x.com",
    "a\\b@x.com",
    "\\a@x.com",
    "ann@example.com\0",
    "ann@exa\\mple.com",
  ])("rejects %j", (value) => {
    expect(isSingleAddress(value)).toBe(false);
  });

  test.prop([
    fc.stringMatching(/^[a-z0-9]{1,8}$/),
    fc.constantFrom("\r", "\n", "\r\n"),
    fc.string({ maxLength: 10 }),
  ])(
    "rejects any address with a line break inside",
    (local, lineBreak, tail) => {
      expect(isSingleAddress(`${local}@example.com${lineBreak}${tail}`)).toBe(
        false,
      );
      expect(isSingleAddress(`${local}${lineBreak}@example.com`)).toBe(false);
    },
  );
});

describe("hasHeaderBreak", () => {
  it.each([
    ["Hi", false],
    ["", false],
    ["Hi there", false],
    ["Hi\nthere", true],
    ["Hi\rthere", true],
    ["Hi\r\nBcc: x@example.com", true],
    ["\n", true],
  ])("%j -> %s", (value, expected) => {
    expect(hasHeaderBreak(value)).toBe(expected);
  });

  test.prop([
    fc.string({ maxLength: 20 }),
    fc.constantFrom("\r", "\n"),
    fc.string({ maxLength: 20 }),
  ])("detects a line break at any position", (head, lineBreak, tail) => {
    expect(hasHeaderBreak(`${head}${lineBreak}${tail}`)).toBe(true);
  });

  test.prop([fc.stringMatching(/^[^\r\n]{0,40}$/)])(
    "accepts any single-line text",
    (value) => {
      expect(hasHeaderBreak(value)).toBe(false);
    },
  );
});
