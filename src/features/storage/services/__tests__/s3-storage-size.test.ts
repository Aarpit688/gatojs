// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockSend } = vi.hoisted(() => ({ mockSend: vi.fn() }));

vi.mock("@aws-sdk/client-s3", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@aws-sdk/client-s3")>();
  return {
    ...actual,
    S3Client: class {
      send = mockSend;
    },
  };
});

import { createS3Storage } from "../s3-storage";

const storage = createS3Storage({
  STORAGE_PROVIDER: "s3",
  S3_ENDPOINT: "http://localhost:9100",
  S3_REGION: "auto",
  S3_ACCESS_KEY_ID: "key",
  S3_SECRET_ACCESS_KEY: "secret",
  S3_BUCKET: "bucket",
  S3_FORCE_PATH_STYLE: true,
});

beforeEach(() => {
  mockSend.mockReset();
});

describe("S3 storage size", () => {
  it("sends HeadObject for the bucket and key and returns ContentLength", async () => {
    mockSend.mockResolvedValue({ ContentLength: 2000 });

    const size = await storage.size("orgs/a/x.pdf");

    expect(size).toBe(2000);
    const command = mockSend.mock.calls[0]?.[0] as {
      constructor: { name: string };
      input: unknown;
    };
    expect(command.constructor.name).toBe("HeadObjectCommand");
    expect(command.input).toEqual({ Bucket: "bucket", Key: "orgs/a/x.pdf" });
  });

  it("returns undefined when HeadObject carries no ContentLength", async () => {
    mockSend.mockResolvedValue({});

    expect(await storage.size("orgs/a/x.pdf")).toBeUndefined();
  });

  it("returns null for a missing object", async () => {
    mockSend.mockRejectedValue(
      Object.assign(new Error("missing"), { name: "NotFound" }),
    );

    expect(await storage.size("orgs/a/x.pdf")).toBeNull();
  });

  it("rethrows other errors", async () => {
    mockSend.mockRejectedValue(new Error("denied"));

    await expect(storage.size("orgs/a/x.pdf")).rejects.toThrow("denied");
  });
});
