import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import type { GatoConfig } from "../gato-config";
import {
  CSP_DIRECTIVES,
  securityProblems,
  type GatoCsp,
  type GatoSecurity,
} from "../gato-config-security";

function withSecurity(security: GatoSecurity): GatoConfig {
  return { security };
}

function withHeaders(headers: Record<string, string>): GatoConfig {
  return withSecurity({ headers });
}

function withCsp(csp: GatoCsp): GatoConfig {
  return withSecurity({ csp });
}

function withDirectives(
  directives: Record<string, readonly string[]>,
): GatoConfig {
  return withCsp({ directives } as GatoCsp);
}

describe("CSP_DIRECTIVES", () => {
  it("lists the fourteen supported directives", () => {
    expect([...CSP_DIRECTIVES]).toEqual([
      "default-src",
      "script-src",
      "style-src",
      "img-src",
      "font-src",
      "connect-src",
      "media-src",
      "frame-src",
      "worker-src",
      "manifest-src",
      "object-src",
      "base-uri",
      "form-action",
      "frame-ancestors",
    ]);
  });
});

describe("securityProblems: valid", () => {
  it("a config without security has no problems", () => {
    expect(securityProblems({})).toEqual([]);
  });

  it("an empty security block has no problems", () => {
    expect(securityProblems(withSecurity({}))).toEqual([]);
  });

  it("the full valid example has no problems", () => {
    expect(
      securityProblems(
        withSecurity({
          headers: {
            "X-Frame-Options": "SAMEORIGIN",
            "Permissions-Policy": "camera=()",
          },
          csp: {
            mode: "report-only",
            directives: {
              "img-src": ["https://images.example.com", "data:"],
              "connect-src": ["https://api.example.com"],
              "script-src": ["https://analytics.example.com"],
            },
            reportUri: "https://reports.example.com/csp",
          },
        }),
      ),
    ).toEqual([]);
  });

  it.each(["enforce", "report-only", "off"] as const)(
    "mode %s is accepted",
    (mode) => {
      expect(securityProblems(withCsp({ mode }))).toEqual([]);
    },
  );
});

describe("securityProblems: header names", () => {
  it("a name with a space is not a header token", () => {
    expect(securityProblems(withHeaders({ "X Frame": "a" }))).toEqual([
      "security.headers.X Frame: not a valid header name",
    ]);
  });

  it("a name with a colon is not a header token", () => {
    expect(securityProblems(withHeaders({ "X-Frame:": "a" }))).toEqual([
      "security.headers.X-Frame:: not a valid header name",
    ]);
  });

  it("an empty name is not a header token", () => {
    expect(securityProblems(withHeaders({ "": "a" }))).toEqual([
      "security.headers.: not a valid header name",
    ]);
  });

  it("Content-Security-Policy points to security.csp", () => {
    expect(
      securityProblems(withHeaders({ "Content-Security-Policy": "x" })),
    ).toEqual([
      "security.headers.Content-Security-Policy: set the policy in security.csp",
    ]);
  });

  it("a lowercase content-security-policy points to security.csp", () => {
    expect(
      securityProblems(withHeaders({ "content-security-policy": "x" })),
    ).toEqual([
      "security.headers.content-security-policy: set the policy in security.csp",
    ]);
  });

  it("Content-Security-Policy-Report-Only points to security.csp", () => {
    expect(
      securityProblems(
        withHeaders({ "Content-Security-Policy-Report-Only": "x" }),
      ),
    ).toEqual([
      "security.headers.Content-Security-Policy-Report-Only: set the policy in security.csp",
    ]);
  });

  it("Set-Cookie is not allowed", () => {
    expect(securityProblems(withHeaders({ "Set-Cookie": "a" }))).toEqual([
      "security.headers.Set-Cookie: not allowed",
    ]);
  });

  it("X-Middleware-Rewrite is not allowed, because Next reads x-middleware-* as instructions", () => {
    expect(
      securityProblems(withHeaders({ "X-Middleware-Rewrite": "/admin" })),
    ).toEqual(["security.headers.X-Middleware-Rewrite: not allowed"]);
  });

  it("a lowercase x-middleware-next is not allowed", () => {
    expect(securityProblems(withHeaders({ "x-middleware-next": "1" }))).toEqual(
      ["security.headers.x-middleware-next: not allowed"],
    );
  });

  it("a name that only contains middleware is allowed", () => {
    expect(
      securityProblems(withHeaders({ "X-Project-Middleware": "1" })),
    ).toEqual([]);
  });

  it("a lowercase set-cookie is not allowed", () => {
    expect(securityProblems(withHeaders({ "set-cookie": "a" }))).toEqual([
      "security.headers.set-cookie: not allowed",
    ]);
  });
});

describe("securityProblems: header values", () => {
  it("a blank value is rejected", () => {
    expect(securityProblems(withHeaders({ "X-Frame-Options": "" }))).toEqual([
      "security.headers.X-Frame-Options: must not be blank",
    ]);
  });

  it("a whitespace-only value is rejected as blank", () => {
    expect(securityProblems(withHeaders({ "X-Frame-Options": "  " }))).toEqual([
      "security.headers.X-Frame-Options: must not be blank",
    ]);
  });

  it("a value with a line feed is rejected", () => {
    expect(
      securityProblems(withHeaders({ "X-Frame-Options": "a\nb" })),
    ).toEqual([
      "security.headers.X-Frame-Options: must not contain line breaks",
    ]);
  });

  it("a value with a carriage return is rejected", () => {
    expect(
      securityProblems(withHeaders({ "X-Frame-Options": "a\rb" })),
    ).toEqual([
      "security.headers.X-Frame-Options: must not contain line breaks",
    ]);
  });

  it("a value with a non-ASCII character is rejected", () => {
    expect(securityProblems(withHeaders({ "X-Frame-Options": "ł" }))).toEqual([
      "security.headers.X-Frame-Options: must contain only visible ASCII characters, spaces or tabs",
    ]);
  });

  it("a value with a NUL character is rejected", () => {
    expect(
      securityProblems(withHeaders({ "X-Frame-Options": "a\u0000b" })),
    ).toEqual([
      "security.headers.X-Frame-Options: must contain only visible ASCII characters, spaces or tabs",
    ]);
  });

  it("a value with a space and a tab is accepted", () => {
    expect(
      securityProblems(
        withHeaders({ "Permissions-Policy": "camera=(),\tmicrophone=()" }),
      ),
    ).toEqual([]);
    expect(
      securityProblems(withHeaders({ "Cache-Control": "no-store, private" })),
    ).toEqual([]);
  });

  it("two names that differ only in case are duplicates", () => {
    expect(
      securityProblems(
        withHeaders({ "x-frame-options": "a", "X-Frame-Options": "b" }),
      ),
    ).toEqual(["security.headers.X-Frame-Options: duplicates x-frame-options"]);
  });

  it("two different names are not duplicates", () => {
    expect(
      securityProblems(
        withHeaders({
          "X-Frame-Options": "DENY",
          "Referrer-Policy": "no-referrer",
        }),
      ),
    ).toEqual([]);
  });
});

describe("securityProblems: csp mode and directives", () => {
  it("an unknown mode is rejected", () => {
    expect(
      securityProblems(withCsp({ mode: "strict" } as unknown as GatoCsp)),
    ).toEqual([
      'security.csp.mode: must be "enforce", "report-only" or "off": strict',
    ]);
  });

  it("an unknown directive is rejected", () => {
    expect(securityProblems(withDirectives({ "scripts-src": [] }))).toEqual([
      "security.csp.directives.scripts-src: unknown directive",
    ]);
  });

  it("a source that smuggles a second directive is rejected", () => {
    expect(
      securityProblems(
        withDirectives({ "img-src": ["https://a.com; script-src *"] }),
      ),
    ).toEqual([
      "security.csp.directives.img-src[0]: must be one source without ';', ',' or spaces: https://a.com; script-src *",
    ]);
  });

  it("the problem names the index of the bad source", () => {
    expect(
      securityProblems(
        withDirectives({
          "img-src": ["'self'", "https://a.com,https://b.com"],
        }),
      ),
    ).toEqual([
      "security.csp.directives.img-src[1]: must be one source without ';', ',' or spaces: https://a.com,https://b.com",
    ]);
  });

  it("'unsafe-inline' in script-src is rejected", () => {
    expect(
      securityProblems(withDirectives({ "script-src": ["'unsafe-inline'"] })),
    ).toEqual([
      "security.csp.directives.script-src[0]: 'unsafe-inline' is not allowed in script-src",
    ]);
  });

  it("'unsafe-eval' in script-src is rejected", () => {
    expect(
      securityProblems(withDirectives({ "script-src": ["'unsafe-eval'"] })),
    ).toEqual([
      "security.csp.directives.script-src[0]: 'unsafe-eval' is not allowed in script-src",
    ]);
  });

  it("unsafe keywords in script-src are rejected in any letter case", () => {
    expect(
      securityProblems(
        withDirectives({ "script-src": ["'UNSAFE-INLINE'", "'Unsafe-Eval'"] }),
      ),
    ).toEqual([
      "security.csp.directives.script-src[0]: 'UNSAFE-INLINE' is not allowed in script-src",
      "security.csp.directives.script-src[1]: 'Unsafe-Eval' is not allowed in script-src",
    ]);
  });

  it("a directive set to undefined is ignored", () => {
    expect(
      securityProblems({
        security: { csp: { directives: { "img-src": undefined } } },
      }),
    ).toEqual([]);
  });

  it("'unsafe-inline' in style-src is accepted", () => {
    expect(
      securityProblems(withDirectives({ "style-src": ["'unsafe-inline'"] })),
    ).toEqual([]);
  });

  it("'unsafe-eval' in img-src is accepted", () => {
    expect(
      securityProblems(withDirectives({ "img-src": ["'unsafe-eval'"] })),
    ).toEqual([]);
  });

  it("an origin in script-src is accepted", () => {
    expect(
      securityProblems(
        withDirectives({ "script-src": ["https://analytics.example.com"] }),
      ),
    ).toEqual([]);
  });
});

describe("securityProblems: reportUri", () => {
  it("an http URL is rejected", () => {
    expect(securityProblems(withCsp({ reportUri: "http://x" }))).toEqual([
      'security.csp.reportUri: must be an https:// URL or start with a single "/": http://x',
    ]);
  });

  it("a protocol-relative URL is rejected", () => {
    expect(securityProblems(withCsp({ reportUri: "//x/csp" }))).toEqual([
      'security.csp.reportUri: must be an https:// URL or start with a single "/": //x/csp',
    ]);
  });

  it.each([
    ["/csp; sandbox"],
    ["/a,b"],
    ["/a b"],
    ["/a\nb"],
    ["/ł"],
    ["https://r.example.com/a b"],
    ["https://r.example.com/csp;x"],
  ])("%j is rejected as more than one plain URL", (reportUri) => {
    expect(securityProblems(withCsp({ reportUri }))).toEqual([
      `security.csp.reportUri: must be one URL without ';', ',', spaces or non-ASCII characters: ${reportUri}`,
    ]);
  });

  it("/api/csp is accepted", () => {
    expect(securityProblems(withCsp({ reportUri: "/api/csp" }))).toEqual([]);
  });

  it("a single-slash path is accepted", () => {
    expect(securityProblems(withCsp({ reportUri: "/csp-report" }))).toEqual([]);
  });

  it("an https URL is accepted", () => {
    expect(
      securityProblems(withCsp({ reportUri: "https://r.example.com/csp" })),
    ).toEqual([]);
  });
});

describe("securityProblems: properties", () => {
  test.prop([fc.string(), fc.constantFrom(";", ",", " ", "\n"), fc.string()])(
    "a source with a separator gives exactly one problem for its index",
    (before, separator, after) => {
      const source = `${before}${separator}${after}`;

      expect(
        securityProblems(withDirectives({ "img-src": ["'self'", source] })),
      ).toEqual([
        `security.csp.directives.img-src[1]: must be one source without ';', ',' or spaces: ${source}`,
      ]);
    },
  );
});
