import { describe, expect, it } from "vitest";
import * as config from "@/i18n/config";
import * as generatedLocales from "@/i18n/locales.generated";
import * as testLocales from "../test-locales";

describe("test locales", () => {
  it("are pl and en with pl as the default", () => {
    expect(testLocales.locales).toEqual(["pl", "en"]);
    expect(testLocales.defaultLocale).toBe("pl");
  });

  it("replace @/i18n/locales.generated in Vitest, whatever .gato/state.json says", () => {
    expect(
      generatedLocales.locales,
      "@/i18n/locales.generated is not aliased to src/test/test-locales.ts",
    ).toBe(testLocales.locales);
  });

  it("are what @/i18n/config exports in Vitest", () => {
    expect(config.locales).toEqual(["pl", "en"]);
    expect(
      config.locales,
      "@/i18n/config does not import @/i18n/locales.generated through the alias",
    ).toBe(testLocales.locales);
  });
});
