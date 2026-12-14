import { describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/shared/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

import en from "@/app/messages/en.json";
import pl from "@/app/messages/pl.json";
import { MAIL_ERROR_CODES, MAIL_ERROR_MESSAGE_KEYS } from "@/shared/lib/mail";

describe("attachment error messages", () => {
  it("has en messages for the attachment codes", () => {
    expect(en.mail.errors).toMatchObject({
      "attachment-not-found": "Attachment not found",
      "attachment-forbidden": "No access to the attachment",
      "attachment-type": "This attachment type is not allowed",
      "attachment-read-failed": "The attachment could not be read.",
    });
  });

  it("has pl messages for the attachment codes", () => {
    expect(pl.mail.errors).toMatchObject({
      "attachment-not-found": "Nie znaleziono załącznika",
      "attachment-forbidden": "Brak dostępu do załącznika",
      "attachment-type": "Niedozwolony typ załącznika",
      "attachment-read-failed": "Nie udało się odczytać załącznika.",
    });
  });

  it("lists the attachment codes", () => {
    expect(MAIL_ERROR_CODES).toEqual(
      expect.arrayContaining([
        "mail.attachment-not-found",
        "mail.attachment-forbidden",
        "mail.attachment-type",
        "mail.attachment-read-failed",
      ]),
    );
  });

  it("maps each attachment code to its message key", () => {
    expect(MAIL_ERROR_MESSAGE_KEYS).toMatchObject({
      "mail.attachment-not-found": "mail.errors.attachment-not-found",
      "mail.attachment-forbidden": "mail.errors.attachment-forbidden",
      "mail.attachment-type": "mail.errors.attachment-type",
      "mail.attachment-read-failed": "mail.errors.attachment-read-failed",
    });
  });
});
