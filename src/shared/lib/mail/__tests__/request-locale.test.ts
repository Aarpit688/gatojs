// @vitest-environment node
import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { localeFromRequest } from "@/shared/lib/mail/request-locale";

function requestWith(headers: Record<string, string>): Request {
  return new Request("https://app.example.com/api/auth/forget-password", {
    headers,
  });
}

describe("localeFromRequest", () => {
  it.each([
    ["the NEXT_LOCALE cookie en", { cookie: "NEXT_LOCALE=en" }, "en"],
    ["the NEXT_LOCALE cookie pl", { cookie: "NEXT_LOCALE=pl" }, "pl"],
    [
      "a cookie among other cookies",
      { cookie: "theme=dark; NEXT_LOCALE=en; session=abc" },
      "en",
    ],
    [
      "the cookie over the referer",
      {
        cookie: "NEXT_LOCALE=pl",
        referer: "https://app.example.com/en/forgot-password",
      },
      "pl",
    ],
    [
      "the cookie en over a pl referer",
      {
        cookie: "NEXT_LOCALE=en",
        referer: "https://app.example.com/pl/forgot-password",
      },
      "en",
    ],
    [
      "the first path segment of the referer without a cookie",
      { referer: "https://app.example.com/en/forgot-password" },
      "en",
    ],
    [
      "a referer that is only the locale segment",
      { referer: "https://app.example.com/en" },
      "en",
    ],
    [
      "an unsupported cookie value falling back to the referer",
      {
        cookie: "NEXT_LOCALE=de",
        referer: "https://app.example.com/en/forgot-password",
      },
      "en",
    ],
    [
      "a referer without a locale segment",
      { referer: "https://app.example.com/forgot-password" },
      "pl",
    ],
    [
      "a referer whose first segment only starts with a locale",
      { referer: "https://app.example.com/english/page" },
      "pl",
    ],
    [
      "a locale that is not the first path segment",
      { referer: "https://app.example.com/account/en" },
      "pl",
    ],
    [
      "a locale in the referer query string only",
      { referer: "https://app.example.com/page?next=/en/x" },
      "pl",
    ],
    [
      "a locale in the referer host",
      { referer: "https://en.example.com/page" },
      "pl",
    ],
    [
      "a cookie whose name only ends with NEXT_LOCALE before the real one",
      { cookie: "NEXT_LOCALEx; NEXT_LOCALE=en" },
      "en",
    ],
    [
      "a cookie value with a leading space",
      { cookie: "NEXT_LOCALE= en" },
      "en",
    ],
    ["an uppercase cookie value", { cookie: "NEXT_LOCALE=EN" }, "pl"],
    ["an empty cookie value", { cookie: "NEXT_LOCALE=" }, "pl"],
    ["a malformed referer", { referer: "::::" }, "pl"],
    ["a malformed cookie", { cookie: "; ; =" }, "pl"],
    ["a cookie with another name", { cookie: "LOCALE=en" }, "pl"],
    ["no relevant headers", {}, "pl"],
  ])("resolves %s", (_label, headers, expected) => {
    expect(localeFromRequest(requestWith(headers))).toBe(expected);
  });

  it("resolves pl without a request", () => {
    expect(localeFromRequest(undefined)).toBe("pl");
  });

  test.prop(
    [
      fc.stringMatching(/^[\t -~]{0,120}$/),
      fc.stringMatching(/^[\t -~]{0,120}$/),
      fc.boolean(),
    ],
    { numRuns: 200 },
  )(
    "any cookie and referer text resolve to null or a supported locale",
    (cookie, referer, withLocaleCookie) => {
      const resolved = localeFromRequest(
        requestWith({
          cookie: withLocaleCookie ? `NEXT_LOCALE=${cookie}` : cookie,
          referer,
        }),
      );

      expect([null, "pl", "en"]).toContain(resolved);
    },
  );

  test.prop(
    [fc.stringMatching(/^[ -~]{0,80}$/), fc.stringMatching(/^[ -~]{0,80}$/)],
    { numRuns: 100 },
  )(
    "never throws and always answers a supported locale for any header text",
    (cookie, referer) => {
      const locale = localeFromRequest(requestWith({ cookie, referer }));

      expect(["pl", "en"]).toContain(locale);
    },
  );

  test.prop([fc.constantFrom("pl", "en"), fc.stringMatching(/^[ -~]{0,60}$/)], {
    numRuns: 50,
  })("a supported cookie wins over any referer", (locale, referer) => {
    const resolved = localeFromRequest(
      requestWith({ cookie: `NEXT_LOCALE=${locale}`, referer }),
    );

    expect(resolved).toBe(locale);
  });

  test.prop([fc.stringMatching(/^[a-zA-Z0-9_-]{1,10}$/)], { numRuns: 100 })(
    "an unsupported cookie value without a referer falls back to the default locale",
    (value) => {
      fc.pre(value !== "en" && value !== "pl");

      expect(
        localeFromRequest(requestWith({ cookie: `NEXT_LOCALE=${value}` })),
      ).toBe("pl");
    },
  );
});
