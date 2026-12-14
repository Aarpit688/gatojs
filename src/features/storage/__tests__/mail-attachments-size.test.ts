// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const provider = vi.hoisted(() => ({
  size: vi.fn(),
  get: vi.fn(),
}));

vi.mock("@/shared/lib/modules/require-module-enabled", () => ({
  isModuleEnabled: () => true,
}));
vi.mock("@/env", () => ({ env: {} }));
vi.mock("../services/storage", () => ({
  getStorageProvider: () => provider,
}));

const KEY = "orgs/org-a/invoices/42.pdf";
const REFERENCE = {
  filename: "invoice-42.pdf",
  contentType: "application/pdf",
  source: "storage",
  key: KEY,
  organizationId: "org-a",
};

async function load() {
  const { mailAttachmentSources } = await import("../mail-attachments");
  const { MailAttachmentTooLargeError, MailAttachmentForbiddenError } =
    await import("@/shared/lib/mail/attachment-sources");
  return {
    source: mailAttachmentSources,
    MailAttachmentTooLargeError,
    MailAttachmentForbiddenError,
  };
}

beforeEach(() => {
  provider.size.mockReset();
  provider.get.mockReset();
  provider.get.mockResolvedValue({
    body: new Uint8Array(2000),
    contentType: undefined,
  });
});

describe("storage mail attachment source size check", () => {
  it("asks the provider for the object size by its full key", async () => {
    provider.size.mockResolvedValue(10);
    provider.get.mockResolvedValue({
      body: new Uint8Array(10),
      contentType: undefined,
    });
    const { source } = await load();

    await source.read(REFERENCE, "org-a", { maxBytes: 1000 });

    expect(provider.size).toHaveBeenCalledWith(KEY);
  });

  it("refuses an object larger than maxBytes without reading its body", async () => {
    provider.size.mockResolvedValue(2000);
    const { source, MailAttachmentTooLargeError } = await load();

    await expect(
      source.read(REFERENCE, "org-a", { maxBytes: 1000 }),
    ).rejects.toBeInstanceOf(MailAttachmentTooLargeError);
    expect(provider.get).not.toHaveBeenCalled();
  });

  it("reads an object whose size equals maxBytes", async () => {
    provider.size.mockResolvedValue(1000);
    provider.get.mockResolvedValue({
      body: new Uint8Array(1000),
      contentType: undefined,
    });
    const { source } = await load();

    const body = await source.read(REFERENCE, "org-a", { maxBytes: 1000 });

    expect(body!.byteLength).toBe(1000);
  });

  it("refuses an object of unknown size without reading its body", async () => {
    provider.size.mockResolvedValue(undefined);
    const { source, MailAttachmentTooLargeError } = await load();

    await expect(
      source.read(REFERENCE, "org-a", { maxBytes: 1000 }),
    ).rejects.toBeInstanceOf(MailAttachmentTooLargeError);
    expect(provider.get).not.toHaveBeenCalled();
  });

  it("refuses a body larger than maxBytes even when size reported less", async () => {
    provider.size.mockResolvedValue(100);
    provider.get.mockResolvedValue({
      body: new Uint8Array(2000),
      contentType: undefined,
    });
    const { source, MailAttachmentTooLargeError } = await load();

    await expect(
      source.read(REFERENCE, "org-a", { maxBytes: 1000 }),
    ).rejects.toBeInstanceOf(MailAttachmentTooLargeError);
  });

  it("returns a body of exactly maxBytes when size reported less", async () => {
    provider.size.mockResolvedValue(100);
    provider.get.mockResolvedValue({
      body: new Uint8Array(1000),
      contentType: undefined,
    });
    const { source } = await load();

    const body = await source.read(REFERENCE, "org-a", { maxBytes: 1000 });

    expect(body!.byteLength).toBe(1000);
  });

  it("returns null for a missing object without reading a body", async () => {
    provider.size.mockResolvedValue(null);
    const { source } = await load();

    expect(
      await source.read(REFERENCE, "org-a", { maxBytes: 1000 }),
    ).toBeNull();
    expect(provider.get).not.toHaveBeenCalled();
  });

  it("does not ask the provider anything for a key outside the scope", async () => {
    const { source } = await load();

    await expect(
      source.read(REFERENCE, "org-b", { maxBytes: 1000 }),
    ).rejects.toThrow();
    expect(provider.size).not.toHaveBeenCalled();
    expect(provider.get).not.toHaveBeenCalled();
  });

  it("propagates a generic Error from size as it is", async () => {
    provider.size.mockRejectedValue(new Error("size boom"));
    const { source, MailAttachmentForbiddenError } = await load();

    const thrown = await source
      .read(REFERENCE, "org-a", { maxBytes: 1000 })
      .then(
        () => undefined,
        (error: unknown) => error,
      );

    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toBe("size boom");
    expect(thrown).not.toBeInstanceOf(MailAttachmentForbiddenError);
  });

  it("propagates a generic Error from get as it is", async () => {
    provider.size.mockResolvedValue(10);
    provider.get.mockRejectedValue(new Error("get boom"));
    const { source, MailAttachmentForbiddenError } = await load();

    const thrown = await source
      .read(REFERENCE, "org-a", { maxBytes: 1000 })
      .then(
        () => undefined,
        (error: unknown) => error,
      );

    expect((thrown as Error).message).toBe("get boom");
    expect(thrown).not.toBeInstanceOf(MailAttachmentForbiddenError);
  });

  it("returns null when the object vanishes between size and get", async () => {
    provider.size.mockResolvedValue(10);
    provider.get.mockResolvedValue(null);
    const { source } = await load();

    expect(
      await source.read(REFERENCE, "org-a", { maxBytes: 1000 }),
    ).toBeNull();
  });
});
