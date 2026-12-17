import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/locales.generated", () => ({
  locales: ["de", "en"],
  defaultLocale: "de",
}));

describe("i18n config", () => {
  it("takes defaultLocale from the generated locales, not a hard-coded pl", async () => {
    const config = await import("@/i18n/config");

    expect(config.defaultLocale).toBe("de");
    expect(config.locales).toEqual(["de", "en"]);
  });
});
