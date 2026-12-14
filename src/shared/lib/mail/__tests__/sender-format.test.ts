import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { formatSender, isValidSenderName, parseSender } from "../sender";

describe("parseSender whitespace and shape", () => {
  it("trims a bare address", () => {
    expect(parseSender("  a@b.c ")).toEqual({ name: null, address: "a@b.c" });
  });

  it("trims a leading space before an unquoted name", () => {
    expect(parseSender(" Acme <a@b.c>")).toEqual({
      name: "Acme",
      address: "a@b.c",
    });
  });

  it("accepts trailing whitespace after the closing bracket", () => {
    expect(parseSender("Acme <a@b.c>  ")).toEqual({
      name: "Acme",
      address: "a@b.c",
    });
  });

  it("returns a null name for an address in angle brackets only", () => {
    expect(parseSender("<a@b.c>")).toEqual({ name: null, address: "a@b.c" });
  });

  it("reads a name written without a space before the bracket", () => {
    expect(parseSender("Acme<a@b.c>")).toEqual({
      name: "Acme",
      address: "a@b.c",
    });
  });

  it("reads a quoted name containing a comma", () => {
    expect(parseSender('"Acme, Inc." <a@b.c>')).toEqual({
      name: "Acme, Inc.",
      address: "a@b.c",
    });
  });

  it("does not read a name from text before a quoted name", () => {
    expect(parseSender('junk "Acme" <a@b.c>')).toEqual({
      name: null,
      address: 'junk "Acme" <a@b.c>',
    });
  });

  it("does not read a name when text follows the closing bracket", () => {
    expect(parseSender("Acme <a@b.c> trailing")).toEqual({
      name: null,
      address: "Acme <a@b.c> trailing",
    });
  });

  it("does not read a name when the address contains a space", () => {
    expect(parseSender("Acme <a b@c.d>")).toEqual({
      name: null,
      address: "Acme <a b@c.d>",
    });
  });
});

describe("formatSender", () => {
  it("returns a plain string as it is", () => {
    expect(formatSender("Acme <a@b.c>")).toBe("Acme <a@b.c>");
  });

  it("returns only the address when there is no name", () => {
    expect(formatSender({ address: "a@b.c" })).toBe("a@b.c");
  });

  it("leaves a plain name unquoted", () => {
    expect(formatSender({ name: "Acme Inc.", address: "a@b.c" })).toBe(
      "Acme Inc. <a@b.c>",
    );
  });

  it("quotes a name containing a comma", () => {
    expect(formatSender({ name: "Acme, Inc.", address: "a@b.c" })).toBe(
      '"Acme, Inc." <a@b.c>',
    );
  });

  it.each([
    [";", "Acme; Inc", '"Acme; Inc" <a@b.c>'],
    [":", "Acme: Inc", '"Acme: Inc" <a@b.c>'],
    ["@", "Acme@Inc", '"Acme@Inc" <a@b.c>'],
    ["(", "Acme (Inc", '"Acme (Inc" <a@b.c>'],
    [")", "Acme) Inc", '"Acme) Inc" <a@b.c>'],
    ["[", "Acme [Inc", '"Acme [Inc" <a@b.c>'],
    ["]", "Acme] Inc", '"Acme] Inc" <a@b.c>'],
  ])("quotes a name containing %s", (_char, name, expected) => {
    expect(formatSender({ name, address: "a@b.c" })).toBe(expected);
  });

  it("quotes a name with a backslash and doubles the backslash", () => {
    expect(formatSender({ name: "A\\B", address: "a@b.c" })).toBe(
      '"A\\\\B" <a@b.c>',
    );
  });

  it("doubles every backslash of a quoted name", () => {
    expect(formatSender({ name: "A\\B\\C", address: "a@b.c" })).toBe(
      '"A\\\\B\\\\C" <a@b.c>',
    );
  });
});

describe("sender name invariants", () => {
  test.prop([
    fc.stringMatching(
      /^[A-Za-z0-9]([A-Za-z0-9 ,;:@()[\].'-]{0,40}[A-Za-z0-9])?$/,
    ),
    fc.stringMatching(/^[a-z]{1,8}@[a-z]{1,8}\.[a-z]{2,3}$/),
  ])(
    "round-trips a valid name and address through format and parse",
    (name, address) => {
      expect(parseSender(formatSender({ name, address }))).toEqual({
        name,
        address,
      });
    },
  );

  test.prop([
    fc.stringMatching(/^[A-Za-z0-9 ]{0,10}$/),
    fc.constantFrom("\r", "\n", "\0", "<", ">", '"'),
    fc.stringMatching(/^[A-Za-z0-9 ]{0,10}$/),
  ])(
    "rejects any name containing a header-breaking or bracket character",
    (a, c, b) => {
      expect(isValidSenderName(`${a}${c}${b}`)).toBe(false);
    },
  );

  test.prop([
    fc.stringMatching(/^[A-Za-z0-9 ]{0,10}$/),
    fc.constantFrom(
      "\t",
      "\x01",
      "\x08",
      "\x0b",
      "\x0c",
      "\x1b",
      "\x1f",
      "\x7f",
      "\u0085",
      " ",
      " ",
    ),
    fc.stringMatching(/^[A-Za-z0-9 ]{0,10}$/),
  ])(
    "rejects any name containing a control or line separator character",
    (a, c, b) => {
      expect(isValidSenderName(`${a}${c}${b}`)).toBe(false);
    },
  );

  test.prop([
    fc.stringMatching(/^[A-Za-z0-9]([A-Za-z0-9 .,-]{0,98}[A-Za-z0-9])?$/),
  ])("accepts a plain name of up to 100 characters", (name) => {
    expect(isValidSenderName(name)).toBe(true);
  });

  it("accepts a name of exactly 100 characters and rejects 101", () => {
    expect(isValidSenderName("a".repeat(100))).toBe(true);
    expect(isValidSenderName("a".repeat(101))).toBe(false);
  });

  it("rejects an empty name", () => {
    expect(isValidSenderName("")).toBe(false);
  });

  it("accepts a name with accented letters and inner spaces", () => {
    expect(isValidSenderName("Zażółć Sp. z o.o.")).toBe(true);
  });
});
