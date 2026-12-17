import { describe, expect, it } from "vitest";
import { fc, test } from "@fast-check/vitest";
import { buildContentSecurityPolicy } from "../csp";

const DEFAULT_POLICY =
  "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

const DEVELOPMENT_POLICY =
  "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

describe("buildContentSecurityPolicy", () => {
  it("returns the GatoJS default policy with the nonce and strict-dynamic in production", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: undefined,
      }),
    ).toEqual({ header: "Content-Security-Policy", value: DEFAULT_POLICY });
  });

  it("returns the default policy for an empty csp and for an explicit enforce mode", () => {
    expect(
      buildContentSecurityPolicy({ nonce: "abc", development: false, csp: {} }),
    ).toEqual({ header: "Content-Security-Policy", value: DEFAULT_POLICY });
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: { mode: "enforce" },
      }),
    ).toEqual({ header: "Content-Security-Policy", value: DEFAULT_POLICY });
  });

  it("adds 'unsafe-eval' to script-src in development only", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: true,
        csp: undefined,
      }),
    ).toEqual({ header: "Content-Security-Policy", value: DEVELOPMENT_POLICY });
  });

  it("puts the given nonce into script-src", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "Zm9vYmFyYmF6cXV4MTIzNA==",
        development: false,
        csp: undefined,
      })?.value,
    ).toBe(
      "default-src 'self'; script-src 'self' 'nonce-Zm9vYmFyYmF6cXV4MTIzNA==' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    );
  });

  it("adds project sources after the GatoJS ones without repeating 'self', and appends a new directive seeded with 'self'", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: {
          directives: {
            "img-src": ["https://cdn.example.com", "'self'"],
            "frame-src": ["https://www.youtube.com"],
          },
        },
      }),
    ).toEqual({
      header: "Content-Security-Policy",
      value:
        "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://cdn.example.com; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; frame-src 'self' https://www.youtube.com",
    });
  });

  it("keeps the GatoJS connect-src source when a project adds an API origin", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: { directives: { "connect-src": ["https://api.example.com"] } },
      })?.value,
    ).toBe(
      "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://api.example.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    );
  });

  it("adds nothing for a directive whose sources are undefined", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: { directives: { "frame-src": undefined } },
      }),
    ).toEqual({
      header: "Content-Security-Policy",
      value:
        "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    });
  });

  it("drops 'none' from object-src when a project adds a source to it", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: { directives: { "object-src": ["https://x.example"] } },
      })?.value,
    ).toBe(
      "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src https://x.example; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    );
  });

  it("drops 'none' from frame-ancestors when a project allows a parent origin", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: { directives: { "frame-ancestors": ["https://partner.example"] } },
      })?.value,
    ).toBe(
      "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors https://partner.example",
    );
  });

  it("keeps 'none' in object-src when the project adds an empty list", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: { directives: { "object-src": [] } },
      })?.value,
    ).toBe(
      "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    );
  });

  it("seeds media-src with the default-src fallback 'self' before the project source", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: { directives: { "media-src": ["https://cdn.example.com"] } },
      })?.value,
    ).toBe(`${DEFAULT_POLICY}; media-src 'self' https://cdn.example.com`);
  });

  it("seeds worker-src with 'self' before blob:", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: { directives: { "worker-src": ["blob:"] } },
      })?.value,
    ).toBe(`${DEFAULT_POLICY}; worker-src 'self' blob:`);
  });

  it("uses the report-only header name with the same policy in report-only mode", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: { mode: "report-only" },
      }),
    ).toEqual({
      header: "Content-Security-Policy-Report-Only",
      value: DEFAULT_POLICY,
    });
  });

  it("returns null when the policy is off, also in development", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: { mode: "off" },
      }),
    ).toBeNull();
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: true,
        csp: { mode: "off" },
      }),
    ).toBeNull();
  });

  it("appends report-uri at the end when reportUri is set", () => {
    expect(
      buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: { reportUri: "/api/csp" },
      }),
    ).toEqual({
      header: "Content-Security-Policy",
      value: `${DEFAULT_POLICY}; report-uri /api/csp`,
    });
  });

  test.prop([fc.domain()])(
    "any added img-src origin keeps the GatoJS img-src sources in front of it",
    (domain) => {
      const value = buildContentSecurityPolicy({
        nonce: "abc",
        development: false,
        csp: { directives: { "img-src": [`https://${domain}`] } },
      })?.value;

      expect(value).toContain(
        `; img-src 'self' data: blob: https://${domain}; `,
      );
      expect(value).toContain(
        "script-src 'self' 'nonce-abc' 'strict-dynamic'; ",
      );
    },
  );

  test.prop([fc.base64String({ minLength: 4, maxLength: 32 })])(
    "any nonce lands in script-src next to strict-dynamic and production never allows eval",
    (nonce) => {
      const value = buildContentSecurityPolicy({
        nonce,
        development: false,
        csp: undefined,
      })?.value;

      expect(value).toContain(
        `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; `,
      );
      expect(value).not.toContain("'unsafe-eval'");
    },
  );
});
