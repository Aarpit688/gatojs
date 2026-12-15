import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { messageArguments } from "../message-format";

describe("messageArguments", () => {
  it("lists argument names sorted, including plural arguments", () => {
    expect(
      messageArguments(
        "Hi {name}, {count, plural, one {# file} other {# files}}",
      ),
    ).toEqual(["count", "name"]);
  });

  it("returns an empty list for a message without arguments", () => {
    expect(messageArguments("Plain")).toEqual([]);
  });

  it("returns null when the message does not parse", () => {
    expect(messageArguments("Broken {")).toBeNull();
  });

  it("includes arguments nested inside a select branch", () => {
    expect(
      messageArguments("{gender, select, male {He {name}} other {They}}"),
    ).toEqual(["gender", "name"]);
  });

  it("includes an argument nested inside a rich-text tag", () => {
    expect(messageArguments("Hi <b>{name}</b>")).toEqual(["name"]);
  });

  test.prop([
    fc.uniqueArray(fc.stringMatching(/^[a-z]{1,6}$/), {
      minLength: 1,
      maxLength: 5,
    }),
  ])("returns every simple argument exactly once, sorted", (names) => {
    const message = names.map((name) => `{${name}}`).join(" and ");

    expect(messageArguments(message)).toEqual([...names].sort());
  });

  test.prop([fc.stringMatching(/^[A-Za-z0-9 .,!]{0,30}$/)])(
    "text without braces has no arguments",
    (text) => {
      expect(messageArguments(text)).toEqual([]);
    },
  );
});
