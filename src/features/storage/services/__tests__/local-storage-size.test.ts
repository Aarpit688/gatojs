// @vitest-environment node
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createLocalStorage } from "../local-storage";

const runsAsRoot = process.getuid?.() === 0;

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "local-storage-size-"));
});

afterEach(async () => {
  await chmod(path.join(root, "locked"), 0o755).catch(() => undefined);
  await rm(root, { recursive: true, force: true });
});

describe("local storage size", () => {
  it("returns the byte length of a file", async () => {
    await writeFile(path.join(root, "a.pdf"), new Uint8Array(1234));

    expect(await createLocalStorage(root).size("a.pdf")).toBe(1234);
  });

  it("returns null for a missing file", async () => {
    expect(await createLocalStorage(root).size("missing.pdf")).toBeNull();
  });

  it("returns null when a parent segment is a file", async () => {
    await writeFile(path.join(root, "a.pdf"), new Uint8Array(1));

    expect(await createLocalStorage(root).size("a.pdf/x.pdf")).toBeNull();
  });

  it("returns null when the key points to a directory", async () => {
    await mkdir(path.join(root, "dir"));

    expect(await createLocalStorage(root).size("dir")).toBeNull();
  });

  it.skipIf(runsAsRoot)("rethrows a permission error", async () => {
    await mkdir(path.join(root, "locked"));
    await writeFile(path.join(root, "locked", "a.pdf"), new Uint8Array(1));
    await chmod(path.join(root, "locked"), 0o000);

    await expect(
      createLocalStorage(root).size("locked/a.pdf"),
    ).rejects.toMatchObject({ code: "EACCES" });
  });
});
