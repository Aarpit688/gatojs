// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const envMock = vi.hoisted(() => ({
  MAIL_PROVIDER: "console" as const,
  EMAIL_FROM: "Gato Project <noreply@example.com>",
  APP_URL: "https://app.example.com",
  TARGET_ENV: "test" as string,
}));

vi.mock("@/shared/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));
vi.mock("@/env", () => ({ env: envMock, gatoConfig: {} }));
vi.mock("@/server-registry.generated", async () => ({
  ...(await import("@/test/message-registry")).messageRegistry(),
  moduleJobs: [],
  moduleSchedules: [],
  jobRuntimes: [],
  gatoConfig: {},
}));
vi.mock("@/shared/lib/prisma", () => ({
  prisma: { organization: { findFirst: async () => null } },
}));

type Mail = typeof import("@/shared/lib/mail");
type Testing = typeof import("@/shared/lib/mail/testing");
type Emails = typeof import("@/shared/lib/mail/emails");

let mail: Mail;
let testing: Testing;
let emails: Emails;
let capture: ReturnType<Testing["captureMail"]>;

function template(messages: Record<string, { greeting: string }>) {
  return mail.defineEmail({
    id: "test.messages",
    props: z.object({ name: z.string() }),
    messages: messages as never,
    subject: ({ messages: picked, props }: never) =>
      `${(picked as { greeting: string }).greeting} ${(props as { name: string }).name}`,
    render: ({ messages: picked }: never) => (
      <p>{(picked as { greeting: string }).greeting} body</p>
    ),
  } as never);
}

describe("template messages", () => {
  beforeEach(async () => {
    vi.resetModules();
    mail = await import("@/shared/lib/mail");
    testing = await import("@/shared/lib/mail/testing");
    emails = await import("@/shared/lib/mail/emails");
    capture = testing.captureMail();
  });

  afterEach(() => {
    capture.restore();
  });

  it("gives the subject and render contexts the messages of the locale", async () => {
    const greeting = template({
      en: { greeting: "Hello" },
      pl: { greeting: "Cześć" },
    });

    await mail.sendEmail({
      template: greeting,
      to: "ann@example.com",
      props: { name: "Ann" },
      locale: "pl",
    });

    expect(capture.sent[0]?.subject).toBe("Cześć Ann");
    expect(capture.sent[0]?.html).toContain("Cześć body");
  });

  it("falls back to the English messages for a locale without its own", async () => {
    const greeting = template({ en: { greeting: "Hello" } });

    await mail.sendEmail({
      template: greeting,
      to: "ann@example.com",
      props: { name: "Ann" },
      locale: "pl",
    });

    expect(capture.sent[0]?.subject).toBe("Hello Ann");
    expect(capture.sent[0]?.html).toContain("Hello body");
  });

  it("keeps the messages on the definition", () => {
    const messages = { en: { greeting: "Hello" } };

    expect(template(messages).messages).toBe(messages);
  });

  it("carries the password reset copy on the definition, unchanged", () => {
    const messages = emails.passwordResetEmail.messages as unknown as Record<
      "pl" | "en",
      Record<string, string>
    >;

    expect(messages.en.subject).toBe("Reset your password");
    expect(messages.en.button).toBe("Reset password");
    expect(messages.pl.subject).toBe("Zresetuj hasło");
    expect(messages.pl.footer).toBe(
      "Jeśli nie prosiłeś o reset hasła, zignoruj tę wiadomość. Link wygaśnie za 48 godzin.",
    );
  });

  it("carries messages on the other core templates", () => {
    expect(emails.welcomeSetPasswordEmail.messages).toBeDefined();
    expect(emails.organizationInvitationEmail.messages).toBeDefined();
  });

  it("renders the password reset subject from the definition messages", async () => {
    await mail.sendEmail({
      template: emails.passwordResetEmail,
      to: "ann@example.com",
      props: { resetUrl: "https://app.example.com/reset/abc" },
      locale: "en",
    });

    expect(capture.sent[0]?.subject).toBe("Reset your password");
  });
});
