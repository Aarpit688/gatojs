import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it } from "vitest";
import {
  GatoConfigError,
  type GatoConfig,
} from "@/shared/lib/modules/gato-config";
import { createGatoProxy } from "../gato-proxy";
import type { ProxyHooks } from "../proxy-hooks";

const DEFAULT_POLICY =
  "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

const BASE64_NONCE_POLICY =
  /^default-src 'self'; script-src 'self' 'nonce-[A-Za-z0-9+/]{22}==' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'$/;

const PUBLIC_FILES: ReadonlySet<string> = new Set([
  "/logo.svg",
  "/.well-known/apple-app-site-association",
  "/my file.png",
]);

interface Harness {
  proxy: (request: NextRequest) => Promise<Response>;
  intlRequests: NextRequest[];
  hookCalls: string[];
}

function harness(
  options: {
    config?: GatoConfig;
    hooks?: ProxyHooks;
    development?: boolean;
    nonce?: (() => string) | null;
    publicFiles?: ReadonlySet<string>;
    intlResponse?: () => Response;
  } = {},
): Harness {
  const intlRequests: NextRequest[] = [];
  const hookCalls: string[] = [];
  const hooks = options.hooks ?? {
    before: () => {
      hookCalls.push("before");
      return undefined;
    },
    after: () => {
      hookCalls.push("after");
    },
  };
  const proxy = createGatoProxy({
    intl: (request) => {
      intlRequests.push(request);
      return options.intlResponse?.() ?? new Response(null, { status: 200 });
    },
    hooks,
    config: options.config ?? {},
    development: options.development ?? false,
    ...(options.nonce === null
      ? {}
      : { nonce: options.nonce ?? (() => "abc") }),
    publicFiles: options.publicFiles ?? PUBLIC_FILES,
  });
  return { proxy, intlRequests, hookCalls };
}

const get = (path: string) => new NextRequest(`http://localhost:3000${path}`);

describe("createGatoProxy: CSP and nonce on page responses", () => {
  it("sets the default policy on the response and forwards the nonce and the policy on the request", async () => {
    const { proxy, intlRequests } = harness();

    const response = await proxy(get("/dashboard"));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-security-policy")).toBe(
      DEFAULT_POLICY,
    );
    expect(intlRequests).toHaveLength(1);
    expect(intlRequests[0]?.headers.get("x-nonce")).toBe("abc");
    expect(intlRequests[0]?.headers.get("content-security-policy")).toBe(
      DEFAULT_POLICY,
    );
  });

  it("keeps the original request headers next to the nonce", async () => {
    const { proxy, intlRequests } = harness();

    await proxy(
      new NextRequest("http://localhost:3000/dashboard", {
        headers: { "accept-language": "en", cookie: "a=1" },
      }),
    );

    expect(intlRequests[0]?.headers.get("accept-language")).toBe("en");
    expect(intlRequests[0]?.headers.get("cookie")).toBe("a=1");
    expect(intlRequests[0]?.nextUrl.pathname).toBe("/dashboard");
  });

  it("forwards the basePath to intl, so it sees the path without it", async () => {
    const { proxy, intlRequests } = harness();

    await proxy(
      new NextRequest("http://localhost:3000/app/dashboard", {
        nextConfig: { basePath: "/app" },
      }),
    );

    expect(intlRequests[0]?.nextUrl.basePath).toBe("/app");
    expect(intlRequests[0]?.nextUrl.pathname).toBe("/dashboard");
  });

  it("sets the policy on a dotted page route", async () => {
    const { proxy, intlRequests } = harness();

    const response = await proxy(get("/en/dashboard/v1.2"));

    expect(response.headers.get("content-security-policy")).toBe(
      DEFAULT_POLICY,
    );
    expect(intlRequests).toHaveLength(1);
  });

  it("adds 'unsafe-eval' in development", async () => {
    const { proxy } = harness({ development: true });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("content-security-policy")).toBe(
      "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    );
  });

  it("applies the project csp directives from the config", async () => {
    const { proxy } = harness({
      config: {
        security: {
          csp: { directives: { "frame-src": ["https://www.youtube.com"] } },
        },
      },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("content-security-policy")).toBe(
      `${DEFAULT_POLICY}; frame-src 'self' https://www.youtube.com`,
    );
  });

  it("sends the report-only header and no enforcing header in report-only mode", async () => {
    const { proxy, intlRequests } = harness({
      config: { security: { csp: { mode: "report-only" } } },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("content-security-policy-report-only")).toBe(
      DEFAULT_POLICY,
    );
    expect(response.headers.get("content-security-policy")).toBeNull();
    expect(intlRequests[0]?.headers.get("x-nonce")).toBe("abc");
  });

  it("sets no policy and no nonce when the policy is off", async () => {
    const { proxy, intlRequests } = harness({
      config: { security: { csp: { mode: "off" } } },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-security-policy")).toBeNull();
    expect(
      response.headers.get("content-security-policy-report-only"),
    ).toBeNull();
    expect(intlRequests[0]?.headers.get("x-nonce")).toBeNull();
    expect(intlRequests[0]?.headers.get("content-security-policy")).toBeNull();
  });

  it("creates a fresh nonce for every request", async () => {
    const issued = ["n1", "n2"];
    const { proxy, intlRequests } = harness({
      nonce: () => issued.shift() ?? "exhausted",
    });

    const first = await proxy(get("/dashboard"));
    const second = await proxy(get("/dashboard"));

    expect(first.headers.get("content-security-policy")).toContain(
      "script-src 'self' 'nonce-n1' 'strict-dynamic';",
    );
    expect(second.headers.get("content-security-policy")).toContain(
      "script-src 'self' 'nonce-n2' 'strict-dynamic';",
    );
    expect(
      intlRequests.map((request) => request.headers.get("x-nonce")),
    ).toEqual(["n1", "n2"]);
  });

  it("uses a random base64 nonce by default, different on each request", async () => {
    const { proxy, intlRequests } = harness({ nonce: null });

    const first = await proxy(get("/dashboard"));
    const second = await proxy(get("/dashboard"));

    expect(first.headers.get("content-security-policy")).toMatch(
      BASE64_NONCE_POLICY,
    );
    expect(second.headers.get("content-security-policy")).toMatch(
      BASE64_NONCE_POLICY,
    );
    expect(intlRequests[0]?.headers.get("x-nonce")).toMatch(
      /^[A-Za-z0-9+/]{22}==$/,
    );
    expect(intlRequests[0]?.headers.get("x-nonce")).not.toBe(
      intlRequests[1]?.headers.get("x-nonce"),
    );
    expect(first.headers.get("content-security-policy")).toContain(
      `'nonce-${intlRequests[0]?.headers.get("x-nonce")}'`,
    );
  });

  it("replaces a policy the intl response set", async () => {
    const { proxy } = harness({
      intlResponse: () =>
        new Response(null, {
          status: 200,
          headers: { "Content-Security-Policy": "default-src *" },
        }),
    });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("content-security-policy")).toBe(
      DEFAULT_POLICY,
    );
  });

  it("keeps the intl redirect status and location", async () => {
    const { proxy } = harness({
      intlResponse: () =>
        new Response(null, {
          status: 307,
          headers: { Location: "http://localhost:3000/en/dashboard" },
        }),
    });

    const response = await proxy(get("/dashboard"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/en/dashboard",
    );
    expect(response.headers.get("content-security-policy")).toBe(
      DEFAULT_POLICY,
    );
  });
});

describe("createGatoProxy: security header overrides", () => {
  it("sets a configured header on the page response", async () => {
    const { proxy } = harness({
      config: { security: { headers: { "X-Frame-Options": "SAMEORIGIN" } } },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("x-frame-options")).toBe("SAMEORIGIN");
  });

  it("overrides the value the intl response set", async () => {
    const { proxy } = harness({
      config: { security: { headers: { "X-Frame-Options": "SAMEORIGIN" } } },
      intlResponse: () =>
        new Response(null, {
          status: 200,
          headers: { "X-Frame-Options": "DENY" },
        }),
    });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("x-frame-options")).toBe("SAMEORIGIN");
  });

  it("sets every configured header", async () => {
    const { proxy } = harness({
      config: {
        security: {
          headers: {
            "X-Frame-Options": "SAMEORIGIN",
            "Cross-Origin-Opener-Policy": "same-origin",
          },
        },
      },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(response.headers.get("cross-origin-opener-policy")).toBe(
      "same-origin",
    );
  });

  it("puts configured headers on a response that before returned", async () => {
    const { proxy } = harness({
      config: { security: { headers: { "X-Frame-Options": "SAMEORIGIN" } } },
      hooks: { before: () => new Response("maintenance", { status: 503 }) },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("x-frame-options")).toBe("SAMEORIGIN");
  });
});

describe("createGatoProxy: project hooks", () => {
  it("ends the chain with the response before returned, still carrying the policy", async () => {
    const { proxy, intlRequests } = harness({
      hooks: { before: () => new Response("maintenance", { status: 503 }) },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.status).toBe(503);
    expect(await response.text()).toBe("maintenance");
    expect(intlRequests).toEqual([]);
    expect(response.headers.get("content-security-policy")).toBe(
      DEFAULT_POLICY,
    );
  });

  it("awaits an async before hook", async () => {
    const { proxy, intlRequests } = harness({
      hooks: {
        before: async () => new Response("blocked", { status: 403 }),
      },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.status).toBe(403);
    expect(intlRequests).toEqual([]);
  });

  it("continues to intl when before returns nothing", async () => {
    const { proxy, intlRequests, hookCalls } = harness();

    const response = await proxy(get("/dashboard"));

    expect(response.status).toBe(200);
    expect(intlRequests).toHaveLength(1);
    expect(hookCalls).toEqual(["before", "after"]);
  });

  it("lets after change the response", async () => {
    const { proxy } = harness({
      hooks: {
        after: (_request, response) => {
          response.headers.set("X-Project", "1");
        },
      },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("x-project")).toBe("1");
  });

  it("runs after once the security headers and the policy are on the response", async () => {
    const seen: (string | null)[] = [];
    const { proxy } = harness({
      config: { security: { headers: { "X-Frame-Options": "SAMEORIGIN" } } },
      hooks: {
        after: (_request, response) => {
          seen.push(response.headers.get("content-security-policy"));
          seen.push(response.headers.get("x-frame-options"));
        },
      },
    });

    await proxy(get("/dashboard"));

    expect(seen).toEqual([DEFAULT_POLICY, "SAMEORIGIN"]);
  });

  it("awaits an async after hook", async () => {
    const { proxy } = harness({
      hooks: {
        after: async (_request, response) => {
          await Promise.resolve();
          response.headers.set("X-Project", "2");
        },
      },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("x-project")).toBe("2");
  });

  it("gives before the original request path", async () => {
    const paths: string[] = [];
    const { proxy } = harness({
      hooks: {
        before: (request) => {
          paths.push(request.nextUrl.pathname);
          return undefined;
        },
      },
    });

    await proxy(get("/en/dashboard"));

    expect(paths).toEqual(["/en/dashboard"]);
  });

  it("rejects with the error before threw", async () => {
    const { proxy, intlRequests } = harness({
      hooks: {
        before: () => {
          throw new Error("boom");
        },
      },
    });

    await expect(proxy(get("/dashboard"))).rejects.toThrow("boom");
    expect(intlRequests).toEqual([]);
  });

  it("rejects with the error after threw", async () => {
    const { proxy } = harness({
      hooks: {
        after: () => {
          throw new Error("after boom");
        },
      },
    });

    await expect(proxy(get("/dashboard"))).rejects.toThrow("after boom");
  });
});

function overriddenRequestHeaders(response: Response): string[] {
  return (response.headers.get("x-middleware-override-headers") ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "");
}

function forwardedRequestHeaderNames(response: Response): string[] {
  return [...response.headers.keys()].filter((name) =>
    name.startsWith("x-middleware-request-"),
  );
}

describe("createGatoProxy: a response from before still forwards the nonce to the page", () => {
  it("adds the nonce and the policy to the request headers of NextResponse.next()", async () => {
    const { proxy } = harness({ hooks: { before: () => NextResponse.next() } });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("x-middleware-request-x-nonce")).toBe("abc");
    expect(
      response.headers.get("x-middleware-request-content-security-policy"),
    ).toBe(DEFAULT_POLICY);
    expect(overriddenRequestHeaders(response)).toEqual(
      expect.arrayContaining(["x-nonce", "content-security-policy"]),
    );
    expect(response.headers.get("content-security-policy")).toBe(
      DEFAULT_POLICY,
    );
  });

  it("adds the nonce and the policy to the request headers of NextResponse.rewrite()", async () => {
    const { proxy } = harness({
      hooks: {
        before: () =>
          NextResponse.rewrite(
            new URL("/maintenance", "http://localhost:3000"),
          ),
      },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "http://localhost:3000/maintenance",
    );
    expect(response.headers.get("x-middleware-request-x-nonce")).toBe("abc");
    expect(
      response.headers.get("x-middleware-request-content-security-policy"),
    ).toBe(DEFAULT_POLICY);
    expect(overriddenRequestHeaders(response)).toEqual(
      expect.arrayContaining(["x-nonce", "content-security-policy"]),
    );
  });

  it("keeps the request headers before already set on NextResponse.next()", async () => {
    const { proxy } = harness({
      hooks: {
        before: (request) => {
          const headers = new Headers(request.headers);
          headers.set("x-tenant", "acme");
          return NextResponse.next({ request: { headers } });
        },
      },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("x-middleware-request-x-tenant")).toBe("acme");
    expect(response.headers.get("x-middleware-request-x-nonce")).toBe("abc");
    expect(overriddenRequestHeaders(response)).toEqual(
      expect.arrayContaining([
        "x-tenant",
        "x-nonce",
        "content-security-policy",
      ]),
    );
  });

  it("adds no request headers to a plain response that ends the request", async () => {
    const { proxy } = harness({
      hooks: { before: () => new Response("x", { status: 503 }) },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.status).toBe(503);
    expect(forwardedRequestHeaderNames(response)).toEqual([]);
    expect(response.headers.get("x-middleware-override-headers")).toBeNull();
  });

  it("forwards no nonce from NextResponse.next() when the policy is off", async () => {
    const { proxy } = harness({
      config: { security: { csp: { mode: "off" } } },
      hooks: { before: () => NextResponse.next() },
    });

    const response = await proxy(get("/dashboard"));

    expect(response.headers.get("x-middleware-request-x-nonce")).toBeNull();
    expect(
      response.headers.get("x-middleware-request-content-security-policy"),
    ).toBeNull();
  });
});

describe("createGatoProxy: request headers forwarded with a hook response", () => {
  it("forwards the original request headers with a plain NextResponse.next(), because Next drops headers missing from the override list", async () => {
    const { proxy } = harness({ hooks: { before: () => NextResponse.next() } });

    const response = await proxy(
      new NextRequest("http://localhost:3000/dashboard", {
        headers: { cookie: "a=1" },
      }),
    );

    expect(response.headers.get("x-middleware-request-cookie")).toBe("a=1");
    expect(overriddenRequestHeaders(response)).toEqual(
      expect.arrayContaining(["cookie", "x-nonce", "content-security-policy"]),
    );
  });

  it("does not list a client report-only policy header that before copied into NextResponse.next()", async () => {
    const { proxy } = harness({
      hooks: {
        before: (request) =>
          NextResponse.next({
            request: { headers: new Headers(request.headers) },
          }),
      },
    });

    const response = await proxy(
      new NextRequest("http://localhost:3000/dashboard", {
        headers: { "content-security-policy-report-only": "x" },
      }),
    );

    expect(overriddenRequestHeaders(response)).not.toContain(
      "content-security-policy-report-only",
    );
    expect(overriddenRequestHeaders(response)).toEqual(
      expect.arrayContaining(["x-nonce", "content-security-policy"]),
    );
  });

  it("does not list a policy header written with a space after the comma", async () => {
    const { proxy } = harness({
      hooks: {
        before: () => {
          const response = NextResponse.next();
          response.headers.set(
            "x-middleware-override-headers",
            "x-a, content-security-policy-report-only",
          );
          response.headers.set("x-middleware-request-x-a", "1");
          return response;
        },
      },
    });

    const response = await proxy(get("/dashboard"));

    expect(overriddenRequestHeaders(response)).toEqual([
      "x-a",
      "x-nonce",
      "content-security-policy",
    ]);
  });

  it("passes the client's headers to intl unchanged, minus the policy headers, when the policy is off", async () => {
    const { proxy, intlRequests } = harness({
      config: { security: { csp: { mode: "off" } } },
    });

    await proxy(
      new NextRequest("http://localhost:3000/dashboard", {
        headers: {
          "accept-language": "en",
          cookie: "a=1",
          "x-nonce": "evil",
          "content-security-policy": "x",
          "content-security-policy-report-only": "x",
        },
      }),
    );

    expect([...(intlRequests[0]?.headers ?? new Headers())]).toEqual([
      ["accept-language", "en"],
      ["cookie", "a=1"],
    ]);
  });

  it("leaves a NextResponse.next() from before without an override list when the policy is off", async () => {
    const { proxy } = harness({
      config: { security: { csp: { mode: "off" } } },
      hooks: { before: () => NextResponse.next() },
    });

    const response = await proxy(
      new NextRequest("http://localhost:3000/dashboard", {
        headers: { cookie: "a=1" },
      }),
    );

    expect(response.headers.get("x-middleware-override-headers")).toBeNull();
    expect(response.headers.get("x-middleware-request-cookie")).toBeNull();
  });
});

describe("createGatoProxy: client-sent nonce and policy headers never reach the page", () => {
  const spoofed = () =>
    new NextRequest("http://localhost:3000/dashboard", {
      headers: {
        "x-nonce": "evil",
        "content-security-policy": "x",
        "content-security-policy-report-only": "x",
      },
    });

  it("replaces them with the real nonce and policy in enforce mode", async () => {
    const { proxy, intlRequests } = harness();

    await proxy(spoofed());

    expect(intlRequests[0]?.headers.get("x-nonce")).toBe("abc");
    expect(intlRequests[0]?.headers.get("content-security-policy")).toBe(
      DEFAULT_POLICY,
    );
    expect(
      intlRequests[0]?.headers.get("content-security-policy-report-only"),
    ).toBeNull();
  });

  it("removes them all when the policy is off", async () => {
    const { proxy, intlRequests } = harness({
      config: { security: { csp: { mode: "off" } } },
    });

    await proxy(spoofed());

    expect(intlRequests[0]?.headers.get("x-nonce")).toBeNull();
    expect(intlRequests[0]?.headers.get("content-security-policy")).toBeNull();
    expect(
      intlRequests[0]?.headers.get("content-security-policy-report-only"),
    ).toBeNull();
  });

  it("forwards only the report-only policy in report-only mode", async () => {
    const { proxy, intlRequests } = harness({
      config: { security: { csp: { mode: "report-only" } } },
    });

    await proxy(spoofed());

    expect(intlRequests[0]?.headers.get("x-nonce")).toBe("abc");
    expect(intlRequests[0]?.headers.get("content-security-policy")).toBeNull();
    expect(
      intlRequests[0]?.headers.get("content-security-policy-report-only"),
    ).toBe(DEFAULT_POLICY);
  });
});

describe("createGatoProxy: files in public/", () => {
  it.each([
    "/logo.svg",
    "/.well-known/apple-app-site-association",
    "/my%20file.png",
  ])(
    "passes %s through untouched, without intl, hooks or a policy",
    async (path) => {
      const { proxy, intlRequests, hookCalls } = harness({
        config: { security: { headers: { "X-Frame-Options": "SAMEORIGIN" } } },
      });

      const response = await proxy(get(path));

      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(response.headers.get("content-security-policy")).toBeNull();
      expect(response.headers.get("x-frame-options")).toBeNull();
      expect(intlRequests).toEqual([]);
      expect(hookCalls).toEqual([]);
    },
  );

  it("does not create a nonce for a public file", async () => {
    const issued: string[] = [];
    const { proxy } = harness({
      nonce: () => {
        issued.push("abc");
        return "abc";
      },
    });

    await proxy(get("/logo.svg"));

    expect(issued).toEqual([]);
  });

  it("treats a path missing from the list as a page", async () => {
    const { proxy, intlRequests, hookCalls } = harness();

    const response = await proxy(get("/reports/x.json"));

    expect(intlRequests).toHaveLength(1);
    expect(hookCalls).toEqual(["before", "after"]);
    expect(response.headers.get("content-security-policy")).toBe(
      DEFAULT_POLICY,
    );
  });

  it("treats a malformed escape as a page", async () => {
    const { proxy, intlRequests } = harness();

    const response = await proxy(get("/%E0%A4%A"));

    expect(intlRequests).toHaveLength(1);
    expect(response.headers.get("content-security-policy")).toBe(
      DEFAULT_POLICY,
    );
  });
});

describe("createGatoProxy: config validation", () => {
  it("throws GatoConfigError at creation for an invalid csp mode", () => {
    let thrown: unknown;
    try {
      harness({
        config: {
          security: {
            csp: { mode: "strict" as unknown as "enforce" },
          },
        },
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(GatoConfigError);
    expect((thrown as GatoConfigError).problems).toEqual([
      'security.csp.mode: must be "enforce", "report-only" or "off": strict',
    ]);
  });

  it("throws GatoConfigError at creation for a forbidden header", () => {
    let thrown: unknown;
    try {
      harness({
        config: { security: { headers: { "Set-Cookie": "a" } } },
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(GatoConfigError);
    expect((thrown as GatoConfigError).problems).toEqual([
      "security.headers.Set-Cookie: not allowed",
    ]);
  });
});
