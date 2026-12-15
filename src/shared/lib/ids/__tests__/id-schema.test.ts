import { describe, expect, it } from "vitest";
import { fc, test } from "@fast-check/vitest";
import { idSchema, isId } from "../id-schema";
import { idSchema as idSchemaFromIndex, isId as isIdFromIndex } from "..";

describe("idSchema", () => {
  it("lower-cases an upper-case UUID", () => {
    expect(idSchema.parse("01A27925-0900-7000-8000-000000000000")).toBe(
      "01a27925-0900-7000-8000-000000000000",
    );
  });

  it("keeps a lower-case UUID unchanged", () => {
    expect(idSchema.parse("87590a0b-b019-8fe3-a98a-a0a463001a0d")).toBe(
      "87590a0b-b019-8fe3-a98a-a0a463001a0d",
    );
  });

  it.each([
    ["a label id", "user-1"],
    ["an empty string", ""],
    ["a number", 42],
    ["a cuid", "clx0d9k2b0000abcd12345678"],
    ["null", null],
    ["a UUID without dashes", "01a2792509007000800000000000000"],
    [
      "a UUID with a trailing character",
      "01a27925-0900-7000-8000-000000000000x",
    ],
  ])("rejects %s", (_name, value) => {
    expect(idSchema.safeParse(value).success).toBe(false);
  });

  it("is re-exported from the ids index", () => {
    expect(
      idSchemaFromIndex.parse("01A27925-0900-7000-8000-000000000000"),
    ).toBe("01a27925-0900-7000-8000-000000000000");
  });

  test.prop([fc.uuid({ version: [1, 2, 3, 4, 5, 6, 7, 8] })])(
    "any UUID parses to its lower-case form and parsing again changes nothing",
    (uuid) => {
      const parsed = idSchema.parse(uuid.toUpperCase());
      expect(parsed).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      );
      expect(parsed).toBe(uuid.toLowerCase());
      expect(idSchema.parse(parsed)).toBe(parsed);
    },
  );
});

describe("isId", () => {
  it("accepts a UUID", () => {
    expect(isId("87590a0b-b019-8fe3-a98a-a0a463001a0d")).toBe(true);
    expect(isId("01a27925-0900-7000-8000-000000000000")).toBe(true);
  });

  it.each([
    ["a label id", "org-a"],
    ["null", null],
    ["undefined", undefined],
    ["a number", 42],
    ["an object", { id: "87590a0b-b019-8fe3-a98a-a0a463001a0d" }],
    ["an empty string", ""],
  ])("rejects %s", (_name, value) => {
    expect(isId(value)).toBe(false);
  });

  it("is re-exported from the ids index", () => {
    expect(isIdFromIndex("87590a0b-b019-8fe3-a98a-a0a463001a0d")).toBe(true);
    expect(isIdFromIndex("org-a")).toBe(false);
  });

  test.prop([fc.anything().filter((value) => typeof value !== "string")])(
    "any non-string value is not an id",
    (value) => {
      expect(isId(value)).toBe(false);
    },
  );
});
