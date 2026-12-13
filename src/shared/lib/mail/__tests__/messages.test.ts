import { describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/shared/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

import en from "@/app/messages/en.json";
import pl from "@/app/messages/pl.json";
import { MAIL_ERROR_CODES, MAIL_ERROR_MESSAGE_KEYS } from "@/shared/lib/mail";

describe("mail error messages", () => {
  it("has en messages for the T1 codes", () => {
    expect(en.mail.errors).toMatchObject({
      "provider-failed": "The email could not be sent",
      "invalid-recipient": "Invalid email address",
      "invalid-header": "Invalid subject or sender name",
      "attachments-unsupported": "Attachments are not supported",
    });
  });

  it("has pl messages for the T1 codes", () => {
    expect(pl.mail.errors).toMatchObject({
      "provider-failed": "Nie udało się wysłać wiadomości",
      "invalid-recipient": "Nieprawidłowy adres e-mail",
      "invalid-header": "Nieprawidłowy temat lub nazwa nadawcy",
      "attachments-unsupported": "Załączniki nie są obsługiwane",
    });
  });

  it("lists the T1 error codes", () => {
    expect(MAIL_ERROR_CODES).toEqual(
      expect.arrayContaining([
        "mail.provider-failed",
        "mail.invalid-recipient",
        "mail.invalid-header",
        "mail.attachments-unsupported",
      ]),
    );
  });

  it("maps each T1 code to its message key", () => {
    expect(MAIL_ERROR_MESSAGE_KEYS).toMatchObject({
      "mail.provider-failed": "mail.errors.provider-failed",
      "mail.invalid-recipient": "mail.errors.invalid-recipient",
      "mail.invalid-header": "mail.errors.invalid-header",
      "mail.attachments-unsupported": "mail.errors.attachments-unsupported",
    });
  });

  it("has exactly one message key per code", () => {
    expect(Object.keys(MAIL_ERROR_MESSAGE_KEYS).sort()).toEqual(
      [...MAIL_ERROR_CODES].sort(),
    );
  });
});
