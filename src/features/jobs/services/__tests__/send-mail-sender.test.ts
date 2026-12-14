// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.hoisted(() => vi.fn());
const sendMail = vi.hoisted(() => vi.fn());
const createTransport = vi.hoisted(() => vi.fn(() => ({ sendMail })));
const envMock = vi.hoisted(() => ({
  MAIL_PROVIDER: undefined as "smtp" | "resend" | "console" | undefined,
  RESEND_API_KEY: undefined as string | undefined,
  SMTP_URL: undefined as string | undefined,
  SMTP_HOST: undefined as string | undefined,
  SMTP_PORT: 587,
  SMTP_USER: undefined as string | undefined,
  SMTP_PASS: undefined as string | undefined,
  SMTP_SECURE: false,
  EMAIL_FROM: "Gato Project <noreply@example.com>",
  TARGET_ENV: "test" as string,
}));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));
vi.mock("nodemailer", () => ({ default: { createTransport } }));
vi.mock("@/shared/lib/logger", () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
  },
}));
vi.mock("@/env", () => ({ env: envMock }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));

type RunSendMail = typeof import("../send-mail-job").runSendMail;
type JobsLib = typeof import("@/shared/lib/jobs");

let runSendMail: RunSendMail;
let JobFailure: JobsLib["JobFailure"];

const PAYLOAD = {
  to: "ann@example.com",
  subject: "Hello Ann",
  html: "<p>Hello Ann</p>",
  text: "Hello Ann",
  templateId: "test.greeting",
};

async function rejection(promise: Promise<unknown>): Promise<Error> {
  const outcome = await promise.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(outcome).toBeInstanceOf(Error);
  return outcome as Error;
}

beforeEach(async () => {
  envMock.MAIL_PROVIDER = undefined;
  envMock.RESEND_API_KEY = undefined;
  envMock.SMTP_URL = "smtp://127.0.0.1:1025";
  envMock.EMAIL_FROM = "Gato Project <noreply@example.com>";
  sendMail.mockReset();
  sendMail.mockResolvedValue({ messageId: "<smtp-1@example.com>" });
  send.mockReset();
  send.mockResolvedValue({ data: { id: "resend-1" }, error: null });
  vi.resetModules();
  ({ runSendMail } = await import("../send-mail-job"));
  ({ JobFailure } = await import("@/shared/lib/jobs"));
});

describe("runSendMail replyTo and senderName", () => {
  it("hands replyTo and the sender name to SMTP and keeps the EMAIL_FROM address", async () => {
    await runSendMail({
      ...PAYLOAD,
      replyTo: "help@acme.example",
      senderName: "Acme",
    });

    const message = sendMail.mock.calls[0]?.[0];
    expect(message.replyTo).toBe("help@acme.example");
    expect(message.from).toEqual({
      name: "Acme",
      address: "noreply@example.com",
    });
  });

  it("hands replyTo and the sender name to Resend", async () => {
    envMock.SMTP_URL = undefined;
    envMock.RESEND_API_KEY = "re_test_key";

    await runSendMail({
      ...PAYLOAD,
      replyTo: "help@acme.example",
      senderName: "Acme",
    });

    const message = send.mock.calls[0]?.[0];
    expect(message.replyTo).toBe("help@acme.example");
    expect(message.from).toBe("Acme <noreply@example.com>");
  });

  it("keeps the configured sender without a senderName", async () => {
    await runSendMail({ ...PAYLOAD, replyTo: "help@acme.example" });

    expect(sendMail.mock.calls[0]?.[0].from).toBe(
      "Gato Project <noreply@example.com>",
    );
  });

  it.each([
    ["a header break", "x@example.com\r\nBcc: e@example.com"],
    ["not an address", "not-an-address"],
    ["a display name", "A <a@example.com>"],
  ])(
    "fails for good without sending for a replyTo that is %s",
    async (_label, replyTo) => {
      const failure = await rejection(runSendMail({ ...PAYLOAD, replyTo }));

      expect(failure).toBeInstanceOf(JobFailure);
      expect((failure as InstanceType<typeof JobFailure>).retryable).toBe(
        false,
      );
      expect(failure.message).toContain("mail.invalid-recipient");
      expect(sendMail).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["a header break", "Acme\r\nBcc: evil@example.com"],
    ["an address in angle brackets", "Evil <evil@example.com>"],
    ["a double quote", 'a"b'],
    ["an empty string", ""],
    ["101 characters", "a".repeat(101)],
  ])(
    "fails for good without sending for a senderName that is %s",
    async (_label, senderName) => {
      const failure = await rejection(runSendMail({ ...PAYLOAD, senderName }));

      expect(failure).toBeInstanceOf(JobFailure);
      expect((failure as InstanceType<typeof JobFailure>).retryable).toBe(
        false,
      );
      expect(failure.message).toContain("mail.invalid-header");
      expect(sendMail).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    },
  );
});
