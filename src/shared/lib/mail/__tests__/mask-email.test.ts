import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { maskEmail } from "@/shared/lib/mail/mask-email";

describe("maskEmail", () => {
  it.each([
    ["ann@example.com", "an*@example.com"],
    ["ab@example.com", "a*@example.com"],
    ["a@example.com", "*@example.com"],
    ["abcdef@example.com", "ab****@example.com"],
    ["no-at-sign", "***"],
    ["@example.com", "***@example.com"],
  ])("masks %s as %s", (email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });

  test.prop([
    fc.stringMatching(/^[a-z0-9._-]{1,16}$/),
    fc.stringMatching(/^[a-z]{1,8}\.[a-z]{2,3}$/),
  ])(
    "hides at least the last character of the local part and keeps the length and the domain",
    (local, domain) => {
      const masked = maskEmail(`${local}@${domain}`);
      const maskedLocal = masked.slice(0, masked.indexOf("@"));

      expect(masked).not.toBe(`${local}@${domain}`);
      expect(masked.length).toBe(local.length + 1 + domain.length);
      expect(masked.endsWith(`@${domain}`)).toBe(true);
      expect(maskedLocal.endsWith("*")).toBe(true);
      expect(maskedLocal.length).toBe(local.length);
      expect(maskedLocal.slice(2)).toMatch(/^\**$/);
      expect(local.startsWith(maskedLocal.replace(/\*+$/, ""))).toBe(true);
    },
  );

  test.prop([fc.stringMatching(/^[^@]{0,30}$/)])(
    "reveals nothing of an input without an at sign",
    (input) => {
      expect(maskEmail(input)).toBe("***");
    },
  );
});
