import { describe, expect, it } from "vitest";
import { fc, test } from "@fast-check/vitest";
import { isPublicFile } from "../public-file";

const PUBLIC_FILES: ReadonlySet<string> = new Set([
  "/logo.svg",
  "/.well-known/apple-app-site-association",
  "/my file.png",
]);

describe("isPublicFile", () => {
  it("finds a listed file", () => {
    expect(isPublicFile("/logo.svg", PUBLIC_FILES)).toBe(true);
  });

  it("finds a listed file inside a dot-directory without an extension", () => {
    expect(
      isPublicFile("/.well-known/apple-app-site-association", PUBLIC_FILES),
    ).toBe(true);
  });

  it("decodes the pathname before the lookup", () => {
    expect(isPublicFile("/my%20file.png", PUBLIC_FILES)).toBe(true);
  });

  it("does not match a page path or a path that only resembles a file", () => {
    expect(isPublicFile("/dashboard", PUBLIC_FILES)).toBe(false);
    expect(isPublicFile("/reports/x.json", PUBLIC_FILES)).toBe(false);
    expect(isPublicFile("/en/logo.svg", PUBLIC_FILES)).toBe(false);
  });

  it("returns false for a malformed escape", () => {
    expect(isPublicFile("/%E0%A4%A", PUBLIC_FILES)).toBe(false);
  });

  it("returns false for a malformed escape even when the disk check would say yes", () => {
    expect(isPublicFile("/%E0%A4%A", new Set(), () => true)).toBe(false);
  });

  it("falls back to the disk check for a file missing from the list", () => {
    expect(isPublicFile("/new.png", new Set(), () => true)).toBe(true);
  });

  it("returns false for a file missing from the list without a disk check", () => {
    expect(isPublicFile("/new.png", new Set())).toBe(false);
  });

  it("returns false when the disk check says the file is not there", () => {
    expect(isPublicFile("/new.png", new Set(), () => false)).toBe(false);
  });

  it("passes the decoded pathname to the disk check", () => {
    const asked: string[] = [];

    const found = isPublicFile("/my%20new.png", new Set(), (path) => {
      asked.push(path);
      return path === "/my new.png";
    });

    expect(found).toBe(true);
    expect(asked).toEqual(["/my new.png"]);
  });

  it("keeps a listed file public whatever the disk check says", () => {
    expect(isPublicFile("/logo.svg", PUBLIC_FILES, () => false)).toBe(true);
  });

  test.prop([
    fc.string({ minLength: 1 }).filter((name) => !name.includes("/")),
  ])(
    "any listed file name is found through its percent-encoded pathname",
    (name) => {
      expect(
        isPublicFile(`/${encodeURIComponent(name)}`, new Set([`/${name}`])),
      ).toBe(true);
    },
  );

  test.prop([
    fc.string({ minLength: 1 }).filter((name) => !name.includes("/")),
  ])("an empty list without a disk check never matches", (name) => {
    expect(isPublicFile(`/${encodeURIComponent(name)}`, new Set())).toBe(false);
  });
});
