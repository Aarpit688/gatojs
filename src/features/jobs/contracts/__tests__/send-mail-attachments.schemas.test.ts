import { describe, expect, it } from "vitest";
import { sendMailPayloadSchema } from "../send-mail.schemas";

const BASE = {
  to: "ann@example.com",
  subject: "Hello Ann",
  html: "<p>Hello Ann</p>",
  text: "Hello Ann",
};

const REFERENCE = {
  filename: "invoice-42.pdf",
  contentType: "application/pdf",
  source: "storage",
  key: "orgs/org-a/invoices/42.pdf",
  organizationId: "org-a",
};

describe("sendMailPayloadSchema attachments", () => {
  it("parses a payload without attachments to one without the field", () => {
    expect("attachments" in sendMailPayloadSchema.parse(BASE)).toBe(false);
  });

  it("keeps references as they are", () => {
    expect(
      sendMailPayloadSchema.parse({ ...BASE, attachments: [REFERENCE] })
        .attachments,
    ).toEqual([REFERENCE]);
  });

  it("accepts a global reference with a null organization", () => {
    expect(
      sendMailPayloadSchema.parse({
        ...BASE,
        attachments: [{ ...REFERENCE, organizationId: null }],
      }).attachments?.[0]?.organizationId,
    ).toBeNull();
  });

  it("strips bytes from a reference so they never reach the worker", () => {
    const parsed = sendMailPayloadSchema.parse({
      ...BASE,
      attachments: [{ ...REFERENCE, content: [1, 2, 3] }],
    });

    expect(parsed.attachments?.[0]).toEqual(REFERENCE);
    expect(JSON.stringify(parsed)).not.toContain('"content"');
  });

  it.each(["filename", "contentType", "source", "key", "organizationId"])(
    "rejects a reference without %s",
    (field) => {
      const incomplete = Object.fromEntries(
        Object.entries(REFERENCE).filter(([name]) => name !== field),
      );

      expect(
        sendMailPayloadSchema.safeParse({
          ...BASE,
          attachments: [incomplete],
        }).success,
      ).toBe(false);
    },
  );

  it("rejects attachments that are not an array", () => {
    expect(
      sendMailPayloadSchema.safeParse({ ...BASE, attachments: REFERENCE })
        .success,
    ).toBe(false);
  });
});
