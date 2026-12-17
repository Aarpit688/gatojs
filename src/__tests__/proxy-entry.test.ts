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
vi.mock("@/public-files.generated", () => ({
  publicFiles: new Set(["/logo.svg"]),
}));
vi.mock("@/gato.config", () => ({
  default: { security: { headers: { "X-Frame-Options": "SAMEORIGIN" } } },
}));
vi.mock("@/gato.proxy", () => ({
  default: {
    after: (_request: Request, response: Response) => {
      response.headers.set("X-Project", "1");
    },
  },
}));

const PRODUCTION_POLICY =
  /^default-src 'self'; script-src 'self' 'nonce-[A-Za-z0-9+/]{22}==' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'$/;

let proxy: (request: NextRequest) => Promise<Response>;
let projectRoot: string;

beforeAll(async () => {
  projectRoot = mkdtempSync(path.join(tmpdir(), "gato-proxy-production-"));
  mkdirSync(path.join(projectRoot, "public"));
  writeFileSync(path.join(projectRoot, "public", "new.png"), "png");
  vi.spyOn(process, "cwd").mockReturnValue(projectRoot);
  vi.stubEnv("NODE_ENV", "production");
  proxy = (await import("@/proxy")).default;
});

afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(projectRoot, { recursive: true, force: true });
});

describe("src/proxy.ts default export", () => {
  it("sets a production policy with a random nonce, the project headers and runs the src/gato.proxy.ts hooks on a page", async () => {
    const response = await proxy(
      new NextRequest("http://localhost:3000/dashboard"),
    );

    expect(response.headers.get("content-security-policy")).toMatch(
      PRODUCTION_POLICY,
    );
    expect(response.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(response.headers.get("x-project")).toBe("1");
    expect(intlRequests.at(-1)?.headers.get("x-nonce")).toMatch(
      /^[A-Za-z0-9+/]{22}==$/,
    );
  });

  it("passes a file from the generated public-files list through untouched", async () => {
    const before = intlRequests.length;

    const response = await proxy(
      new NextRequest("http://localhost:3000/logo.svg"),
    );

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("content-security-policy")).toBeNull();
    expect(response.headers.get("x-project")).toBeNull();
    expect(intlRequests.length).toBe(before);
  });

  it("treats a file that is on disk in public/ but missing from the generated list as a page in production", async () => {
    const before = intlRequests.length;

    const response = await proxy(
      new NextRequest("http://localhost:3000/new.png"),
    );

    expect(response.headers.get("x-middleware-next")).toBeNull();
    expect(response.headers.get("content-security-policy")).toMatch(
      PRODUCTION_POLICY,
    );
    expect(intlRequests.length).toBe(before + 1);
  });
});
