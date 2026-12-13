import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { USERS_ERROR_CODES } from "../error-codes";
import en from "../../i18n/en.json";
import pl from "../../i18n/pl.json";

describe("browser-called impersonation log commands are removed", () => {
  it("impersonation-commands.ts no longer exists", () => {
    expect(
      existsSync(
        join(
          __dirname,
          "..",
          "..",
          "services",
          "commands",
          "impersonation-commands.ts",
        ),
      ),
    ).toBe(false);
  });

  it("users.impersonation-log-failed is not a users error code", () => {
    expect(USERS_ERROR_CODES).not.toContain("users.impersonation-log-failed");
  });

  it.each([
    ["en", en],
    ["pl", pl],
  ])(
    "the %s users messages have no impersonation-log-failed text",
    (_locale, messages) => {
      expect(messages.errors).not.toHaveProperty("impersonation-log-failed");
      expect(JSON.stringify(messages)).not.toContain(
        "impersonation-log-failed",
      );
    },
  );
});
