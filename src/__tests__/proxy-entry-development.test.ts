import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const { intlRequests } = vi.hoisted(() => ({
  intlRequests: [] as Request[],
}));

vi.mock("next-intl/middleware", () => ({
  default: () => (request: Request) => {
    intlRequests.push(request);
    return new Response(null, { status: 200 });
  },
}));
vi.mock("@/i18n/routing", () => ({ routing: {} }));
vi.mock("@/public-files.generated", () => ({ publicFiles: new Set() }));
vi.mock("@/gato.config", () => ({ default: {} }));
vi.mock("@/gato.proxy", () => ({ default: {} }));

const DEVELOPMENT_POLICY =
  /^default-src 'self'; script-src 'self' 'nonce-[A-Za-z0-9+/]{22}==' 'strict-dynamic' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'$/;

let proxy: (request: NextRequest) => Promise<Response>;
let projectRoot: string;

beforeAll(async () => {
  projectRoot = mkdtempSync(path.join(tmpdir(), "gato-proxy-development-"));
  mkdirSync(path.join(projectRoot, "public", "sub"), { recursive: true });
  writeFileSync(path.join(projectRoot, "public", "new.png"), "png");
  writeFileSync(path.join(projectRoot, "package.json"), "{}");
  vi.spyOn(process, "cwd").mockReturnValue(projectRoot);
  vi.stubEnv("NODE_ENV", "development");
  vi.resetModules();
  proxy = (await import("@/proxy")).default;
});

afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(projectRoot, { recursive: true, force: true });
});

const get = (pathname: string) =>
  new NextRequest(`http://localhost:3000${pathname}`);

describe("src/proxy.ts in development", () => {
  it("passes a file found in public/ on disk through untouched before gato generate lists it", async () => {
    const before = intlRequests.length;

    const response = await proxy(get("/new.png"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("content-security-policy")).toBeNull();
    expect(intlRequests.length).toBe(before);
  });

  it("sets the development policy with 'unsafe-eval' on a page", async () => {
    const before = intlRequests.length;

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("content-security-policy")).toMatch(
      DEVELOPMENT_POLICY,
    );
    expect(intlRequests.length).toBe(before + 1);
  });

  it("treats an encoded path that climbs out of public/ as a page", async () => {
    const before = intlRequests.length;

    const response = await proxy(get("/..%2Fpackage.json"));

    expect(response.headers.get("x-middleware-next")).toBeNull();
    expect(response.headers.get("content-security-policy")).toMatch(
      DEVELOPMENT_POLICY,
    );
    expect(intlRequests.length).toBe(before + 1);
  });

  it("treats a directory in public/ as a page", async () => {
    const before = intlRequests.length;

    const response = await proxy(get("/sub"));

    expect(response.headers.get("x-middleware-next")).toBeNull();
    expect(response.headers.get("content-security-policy")).toMatch(
      DEVELOPMENT_POLICY,
    );
    expect(intlRequests.length).toBe(before + 1);
  });

  it("treats a path below a file in public/ as a page without rejecting", async () => {
    const before = intlRequests.length;

    const response = await proxy(get("/new.png/x"));

    expect(response.headers.get("x-middleware-next")).toBeNull();
    expect(response.headers.get("content-security-policy")).toMatch(
      DEVELOPMENT_POLICY,
    );
    expect(intlRequests.length).toBe(before + 1);
  });

  it("treats a name too long for the file system as a page without rejecting", async () => {
    const before = intlRequests.length;

    const response = await proxy(get(`/${"a".repeat(300)}.png`));

    expect(response.headers.get("x-middleware-next")).toBeNull();
    expect(response.headers.get("content-security-policy")).toMatch(
      DEVELOPMENT_POLICY,
    );
    expect(intlRequests.length).toBe(before + 1);
  });
});
