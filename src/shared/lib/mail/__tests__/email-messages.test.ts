// @vitest-environment node
import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import {
  createEmailTranslator,
  emailMessagesPath,
} from "@/shared/lib/mail/email-messages";

const messages = {
  auth: {
    emails: {
      "password-reset": {
        subject: "Reset your password",
        greeting: "Hi {name},",
        echo: "{value}",
      },
    },
  },
  organizations: {
    emails: {
      invitation: { subject: "Invitation to {organizationName}" },
    },
  },
  users: {
    emails: {
      "impersonation-notice": {
        "session-end": "The session lasts until {latestEndAt} at the latest.",
      },
    },
  },
};

describe("emailMessagesPath", () => {
  it.each([
    ["auth.password-reset", "auth.emails.password-reset"],
    ["organizations.invitation", "organizations.emails.invitation"],
    ["users.welcome", "users.emails.welcome"],
    ["users.impersonation-notice", "users.emails.impersonation-notice"],
  ])("maps the email id %s to the messages path %s", (id, path) => {
    expect(emailMessagesPath(id)).toBe(path);
  });

  test.prop([
    fc.stringMatching(/^[a-z0-9-]{1,12}$/),
    fc.stringMatching(/^[a-z0-9-]{1,12}$/),
  ])(
    "the path keeps the module first, then emails, then the email name",
    (module, name) => {
      const segments = emailMessagesPath(`${module}.${name}`).split(".");
      expect(segments).toEqual([module, "emails", name]);
    },
  );
});

describe("createEmailTranslator", () => {
  it("reads a key relative to the email id's messages path", () => {
    const t = createEmailTranslator({
      id: "auth.password-reset",
      locale: "en",
      messages,
    });

    expect(t("subject")).toBe("Reset your password");
  });

  it("scopes each email to its own module's namespace", () => {
    const invitation = createEmailTranslator({
      id: "organizations.invitation",
      locale: "en",
      messages,
    });
    const notice = createEmailTranslator({
      id: "users.impersonation-notice",
      locale: "en",
      messages,
    });

    expect(invitation("subject", { organizationName: "Acme" })).toBe(
      "Invitation to Acme",
    );
    expect(notice("session-end", { latestEndAt: "11:00" })).toBe(
      "The session lasts until 11:00 at the latest.",
    );
  });

  it("formats ICU placeholders with the given values", () => {
    const t = createEmailTranslator({
      id: "auth.password-reset",
      locale: "en",
      messages,
    });

    expect(t("greeting", { name: "Ann" })).toBe("Hi Ann,");
  });

  it("does not parse ICU syntax inside a value", () => {
    const t = createEmailTranslator({
      id: "organizations.invitation",
      locale: "en",
      messages,
    });

    expect(t("subject", { organizationName: "{x} 'quoted'" })).toBe(
      "Invitation to {x} 'quoted'",
    );
  });

  test.prop([fc.string()])("a value is inserted verbatim", (value) => {
    const t = createEmailTranslator({
      id: "auth.password-reset",
      locale: "en",
      messages,
    });

    expect(t("echo", { value })).toBe(value);
  });

  it("throws MailOptionsError naming the full key and the locale for a missing key", () => {
    const t = createEmailTranslator({
      id: "auth.password-reset",
      locale: "en",
      messages,
    });

    expect(() => t("missing")).toThrow(
      expect.objectContaining({
        name: "MailOptionsError",
        message:
          "Missing email message auth.emails.password-reset.missing (en)",
      }),
    );
  });

  it("names the pl locale in the missing-key error", () => {
    const t = createEmailTranslator({
      id: "users.welcome",
      locale: "pl",
      messages,
    });

    expect(() => t("subject")).toThrow(
      "Missing email message users.emails.welcome.subject (pl)",
    );
  });

  it("does not throw when created for an email without i18n keys, only when called", () => {
    const create = () =>
      createEmailTranslator({ id: "reports.weekly", locale: "en", messages });

    expect(create).not.toThrow();
    expect(() => create()("subject")).toThrow(
      "Missing email message reports.emails.weekly.subject (en)",
    );
  });

  it("throws MailOptionsError instead of stepping into a string value", () => {
    const t = createEmailTranslator({
      id: "auth.password-reset",
      locale: "en",
      messages,
    });

    expect(() => t("subject.0")).toThrow(
      expect.objectContaining({
        name: "MailOptionsError",
        message:
          "Missing email message auth.emails.password-reset.subject.0 (en)",
      }),
    );
  });

  it("throws MailOptionsError instead of a TypeError for a null node on the path", () => {
    const t = createEmailTranslator({
      id: "auth.password-reset",
      locale: "en",
      messages: { auth: { emails: null } },
    });

    expect(() => t("subject")).toThrow(
      expect.objectContaining({
        name: "MailOptionsError",
        message:
          "Missing email message auth.emails.password-reset.subject (en)",
      }),
    );
  });
});
