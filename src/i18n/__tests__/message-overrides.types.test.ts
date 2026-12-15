import { describe, expect, it } from "vitest";
import { defineMessageOverrides } from "../message-overrides";

describe("defineMessageOverrides types", () => {
  it("accepts an existing key", () => {
    expect(
      defineMessageOverrides({ en: { auth: { "sign-in-title": "x" } } }),
    ).toEqual({ en: { auth: { "sign-in-title": "x" } } });
  });

  it("rejects a misspelled key at type level", () => {
    // @ts-expect-error unknown message key
    defineMessageOverrides({ en: { auth: { "sign-in-titel": "x" } } });
  });

  it("rejects an unknown locale at type level", () => {
    // @ts-expect-error unknown locale
    defineMessageOverrides({ de: {} });
  });

  it("rejects a non-string message at type level", () => {
    // @ts-expect-error message must be a string
    defineMessageOverrides({ en: { auth: { "sign-in-title": 1 } } });
  });
});
