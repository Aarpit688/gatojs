// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/shared/lib/modules/require-module-enabled", () => ({
  isModuleEnabled: () => true,
}));
vi.mock("@/env", () => ({ env: {} }));

let root: string;

async function load() {
  vi.resetModules();
  const api = await import("../api");
  const { mailAttachmentSources } = await import("../mail-attachments");
  const { MailAttachmentForbiddenError, MailAttachmentTooLargeError } =
    await import("@/shared/lib/mail/attachment-sources");
  return {
    api,
    source: mailAttachmentSources,
    MailAttachmentForbiddenError,
    MailAttachmentTooLargeError,
  };
}

const ROOMY = { maxBytes: 1_000_000 };
const bytes = (text: string) => new TextEncoder().encode(text);

function reference(key: string, organizationId: string | null) {
  return {
    filename: "invoice-42.pdf",
    contentType: "application/pdf",
    source: "storage",
    key,
    organizationId,
  };
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "storage-mail-attachments-"));
  vi.stubEnv("STORAGE_PROVIDER", "local");
  vi.stubEnv("STORAGE_LOCAL_PATH", root);
  vi.stubEnv("NODE_ENV", "test");
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

describe("storage mail attachment source", () => {
  it("reads the bytes of an object in the organization scope", async () => {
    const { api, source } = await load();
    const scope = api.organizationScope({ organizationId: "org-a" });
    const key = api.storageKey(scope, "invoices", "42.pdf");
    await api.putObject(scope, key, bytes("pdf-a"), "application/pdf");

    const body = await source.read(reference(key, "org-a"), "org-a", ROOMY);

    expect(key).toBe("orgs/org-a/invoices/42.pdf");
    expect(Array.from(body!)).toEqual([112, 100, 102, 45, 97]);
  });

  it("returns null for a missing object", async () => {
    const { source } = await load();

    expect(
      await source.read(
        reference("orgs/org-a/invoices/missing.pdf", "org-a"),
        "org-a",
        ROOMY,
      ),
    ).toBeNull();
  });

  it("reads the object of the message organization when two organizations hold the same path", async () => {
    const { api, source } = await load();
    const orgA = api.organizationScope({ organizationId: "org-a" });
    const orgB = api.organizationScope({ organizationId: "org-b" });
    await api.putObject(
      orgA,
      api.storageKey(orgA, "invoices", "42.pdf"),
      bytes("A"),
      "application/pdf",
    );
    await api.putObject(
      orgB,
      api.storageKey(orgB, "invoices", "42.pdf"),
      bytes("B"),
      "application/pdf",
    );

    const body = await source.read(
      reference("orgs/org-a/invoices/42.pdf", "org-a"),
      "org-a",
      ROOMY,
    );

    expect(Array.from(body!)).toEqual([65]);
  });

  it("refuses a key of another organization with MailAttachmentForbiddenError and does not return its bytes", async () => {
    const { api, source, MailAttachmentForbiddenError } = await load();
    const orgB = api.organizationScope({ organizationId: "org-b" });
    const key = api.storageKey(orgB, "invoices", "secret.pdf");
    await api.putObject(orgB, key, bytes("secret"), "application/pdf");

    await expect(
      source.read(reference(key, "org-a"), "org-a", ROOMY),
    ).rejects.toBeInstanceOf(MailAttachmentForbiddenError);
  });

  it("scopes by the organization the message is sent for, not by the reference", async () => {
    const { api, source, MailAttachmentForbiddenError } = await load();
    const orgB = api.organizationScope({ organizationId: "org-b" });
    const key = api.storageKey(orgB, "invoices", "secret.pdf");
    await api.putObject(orgB, key, bytes("secret"), "application/pdf");

    await expect(
      source.read(reference(key, "org-b"), "org-a", ROOMY),
    ).rejects.toBeInstanceOf(MailAttachmentForbiddenError);
  });

  it.each([
    "../org-b/secret.pdf",
    "orgs/org-a/../org-b/invoices/secret.pdf",
    "orgs/org-a/invoices/..\\x.pdf",
    "",
  ])(
    "refuses the malformed key %j with MailAttachmentForbiddenError",
    async (key) => {
      const { source, MailAttachmentForbiddenError } = await load();

      await expect(
        source.read(reference(key, "org-a"), "org-a", ROOMY),
      ).rejects.toBeInstanceOf(MailAttachmentForbiddenError);
    },
  );

  it("reads a global object when the message has no organization", async () => {
    const { api, source } = await load();
    const key = api.storageKey(api.globalScope(), "templates", "terms.pdf");
    await api.putObject(
      api.globalScope(),
      key,
      bytes("terms"),
      "application/pdf",
    );

    const body = await source.read(reference(key, null), null, ROOMY);

    expect(key).toBe("global/templates/terms.pdf");
    expect(Array.from(body!)).toEqual([116, 101, 114, 109, 115]);
  });

  it("refuses an organization key when the message has no organization", async () => {
    const { api, source, MailAttachmentForbiddenError } = await load();
    const orgA = api.organizationScope({ organizationId: "org-a" });
    const key = api.storageKey(orgA, "invoices", "42.pdf");
    await api.putObject(orgA, key, bytes("pdf-a"), "application/pdf");

    await expect(
      source.read(reference(key, null), null, ROOMY),
    ).rejects.toBeInstanceOf(MailAttachmentForbiddenError);
  });

  it("refuses an object larger than maxBytes with MailAttachmentTooLargeError", async () => {
    const { api, source, MailAttachmentTooLargeError } = await load();
    const scope = api.organizationScope({ organizationId: "org-a" });
    const key = api.storageKey(scope, "invoices", "big.pdf");
    await api.putObject(scope, key, new Uint8Array(2000), "application/pdf");

    await expect(
      source.read(reference(key, "org-a"), "org-a", { maxBytes: 1000 }),
    ).rejects.toBeInstanceOf(MailAttachmentTooLargeError);
  });

  it("returns an object of exactly maxBytes", async () => {
    const { api, source } = await load();
    const scope = api.organizationScope({ organizationId: "org-a" });
    const key = api.storageKey(scope, "invoices", "exact.pdf");
    await api.putObject(scope, key, new Uint8Array(2000), "application/pdf");

    const body = await source.read(reference(key, "org-a"), "org-a", {
      maxBytes: 2000,
    });

    expect(body!.byteLength).toBe(2000);
  });
});
