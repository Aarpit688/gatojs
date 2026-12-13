import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const I18N_DIR = path.resolve(__dirname, "..");

function messages(locale: "en" | "pl"): Record<string, unknown> {
  return JSON.parse(
    readFileSync(path.join(I18N_DIR, `${locale}.json`), "utf8"),
  );
}

describe("users.blocked-hint", () => {
  it("reads as the English hint", () => {
    expect(messages("en")["blocked-hint"]).toBe(
      "Not available while you act as another user",
    );
  });

  it("reads as the Polish hint", () => {
    expect(messages("pl")["blocked-hint"]).toBe(
      "Niedostępne, gdy działasz jako inny użytkownik",
    );
  });
});
