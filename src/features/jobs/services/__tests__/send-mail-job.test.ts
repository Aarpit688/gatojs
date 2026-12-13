// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.hoisted(() => vi.fn());
const sendMail = vi.hoisted(() => vi.fn());
const createTransport = vi.hoisted(() => vi.fn(() => ({ sendMail })));
const info = vi.hoisted(() => vi.fn());
const error = vi.hoisted(() => vi.fn());
const warn = vi.hoisted(() => vi.fn());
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
  logger: { info, error, warn, debug: vi.fn() },
}));
vi.mock("@/env", () => ({ env: envMock }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));

type RunSendMail = typeof import("../send-mail-job").runSendMail;
type Testing = typeof import("@/shared/lib/mail/testing");
type JobsLib = typeof import("@/shared/lib/jobs");

let runSendMail: RunSendMail;
let testing: Testing;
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
  info.mockReset();
  error.mockReset();
  warn.mockReset();
  vi.resetModules();
  ({ runSendMail } = await import("../send-mail-job"));
  testing = await import("@/shared/lib/mail/testing");
  ({ JobFailure } = await import("@/shared/lib/jobs"));
});

describe("runSendMail", () => {
  it("delivers the payload through SMTP with the configured sender and the auto-submitted header", async () => {
    await runSendMail(PAYLOAD);

    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0]?.[0]).toEqual({
      from: "Gato Project <noreply@example.com>",
      to: "ann@example.com",
      subject: "Hello Ann",
      html: "<p>Hello Ann</p>",
      text: "Hello Ann",
      headers: { "Auto-Submitted": "auto-generated" },
    });
  });

  it("delivers through Resend when that is the provider", async () => {
    envMock.SMTP_URL = undefined;
    envMock.RESEND_API_KEY = "re_test_key";
    send.mockResolvedValue({ data: { id: "resend-1" }, error: null });

    await runSendMail(PAYLOAD);

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toMatchObject({
      from: "Gato Project <noreply@example.com>",
      to: ["ann@example.com"],
      subject: "Hello Ann",
    });
  });

  it("reads EMAIL_FROM when the job runs, not when it was loaded", async () => {
    envMock.EMAIL_FROM = "Later Sender <later@example.com>";

    await runSendMail(PAYLOAD);

    expect(sendMail.mock.calls[0]?.[0]).toMatchObject({
      from: "Later Sender <later@example.com>",
    });
  });

  it("delivers a payload without a template id", async () => {
    const withoutTemplate: Record<string, unknown> = { ...PAYLOAD };
    delete withoutTemplate.templateId;

    await runSendMail(withoutTemplate as typeof PAYLOAD);

    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it("throws a plain retryable Error when Resend answers with an error", async () => {
    envMock.SMTP_URL = undefined;
    envMock.RESEND_API_KEY = "re_test_key";
    send.mockResolvedValue({ data: null, error: { message: "rate limited" } });

    const failure = await rejection(runSendMail(PAYLOAD));

    expect(failure).not.toBeInstanceOf(JobFailure);
    expect(failure.message).toContain("rate limited");
  });

  it("throws a plain retryable Error when the SMTP transport fails", async () => {
    sendMail.mockRejectedValue(new Error("connection refused"));

    const failure = await rejection(runSendMail(PAYLOAD));

    expect(failure).not.toBeInstanceOf(JobFailure);
  });

  it.each([
    ["not an address", "bad"],
    ["an empty string", ""],
    ["two addresses", "ann@example.com,bob@example.com"],
    [
      "an address with a header break",
      "ann@example.com\r\nBcc: eve@example.com",
    ],
  ])(
    "fails for good without sending for a recipient that is %s",
    async (_label, to) => {
      const failure = await rejection(runSendMail({ ...PAYLOAD, to }));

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
    ["an empty string", ""],
    ["a header break", "Hi\r\nBcc: x@y.z"],
  ])(
    "fails for good without sending for a subject that is %s",
    async (_label, subject) => {
      const failure = await rejection(runSendMail({ ...PAYLOAD, subject }));

      expect(failure).toBeInstanceOf(JobFailure);
      expect((failure as InstanceType<typeof JobFailure>).retryable).toBe(
        false,
      );
      expect(failure.message).toContain("mail.invalid-header");
      expect(sendMail).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    },
  );

  it.each([
    [
      "an SMTP code and response code",
      Object.assign(new Error("x"), {
        code: "ECONNREFUSED",
        responseCode: 421,
      }),
      "mail provider failed (ECONNREFUSED 421): x",
    ],
    [
      "only a code",
      Object.assign(new Error("x"), { code: "ETIMEDOUT" }),
      "mail provider failed (ETIMEDOUT): x",
    ],
    [
      "only a numeric response code",
      Object.assign(new Error("x"), { responseCode: 550 }),
      "mail provider failed (550): x",
    ],
    ["no code at all", new Error("x"), "mail provider failed: x"],
    [
      "a code that is neither string nor number",
      Object.assign(new Error("x"), {
        code: { nested: true },
        responseCode: null,
      }),
      "mail provider failed: x",
    ],
    ["a string rejection", "boom", "mail provider failed: boom"],
    ["a null rejection", null, "mail provider failed: null"],
  ])(
    "reports a provider failure with %s",
    async (_label, rejected, expectedMessage) => {
      sendMail.mockRejectedValue(rejected);

      const failure = await rejection(runSendMail(PAYLOAD));

      expect(failure).not.toBeInstanceOf(JobFailure);
      expect(failure.message).toBe(expectedMessage);
    },
  );

  it("masks the recipient address inside a provider failure message", async () => {
    sendMail.mockRejectedValue(
      Object.assign(new Error("550 ann@example.com rejected"), {
        code: "EENVELOPE",
        responseCode: 550,
      }),
    );

    const failure = await rejection(runSendMail(PAYLOAD));

    expect(failure.message).not.toContain("ann@example.com");
    expect(failure.message).toContain("(EENVELOPE 550)");
  });

  it("logs the console delivery without a templateId key when the payload has none", async () => {
    envMock.MAIL_PROVIDER = "console";
    const withoutTemplate: Record<string, unknown> = { ...PAYLOAD };
    delete withoutTemplate.templateId;

    await runSendMail(withoutTemplate as typeof PAYLOAD);

    expect(info).toHaveBeenCalledTimes(1);
    const fields = info.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(Object.keys(fields)).not.toContain("templateId");
    expect(fields.subject).toBe("Hello Ann");
  });

  it("logs the console delivery with the templateId when the payload has one", async () => {
    envMock.MAIL_PROVIDER = "console";

    await runSendMail(PAYLOAD);

    expect(info.mock.calls[0]?.[1]).toMatchObject({
      templateId: "test.greeting",
    });
  });

  it("does not send under the console provider and resolves", async () => {
    envMock.MAIL_PROVIDER = "console";

    await expect(runSendMail(PAYLOAD)).resolves.toBeUndefined();

    expect(sendMail).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("neither delivers nor records under an active captureMail", async () => {
    const capture = testing.captureMail();

    await expect(runSendMail(PAYLOAD)).resolves.toBeUndefined();

    expect(capture.sent).toEqual([]);
    expect(sendMail).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    capture.restore();
  });

  it("delivers again after the capture is restored", async () => {
    testing.captureMail().restore();

    await runSendMail(PAYLOAD);

    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});
