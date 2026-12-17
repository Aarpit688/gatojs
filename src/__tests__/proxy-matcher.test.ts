import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/middleware", () => ({ default: () => () => undefined }));
vi.mock("@/i18n/routing", () => ({ routing: {} }));

import { config } from "@/proxy";

const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url });

describe("matcher proxy.ts", () => {
  it.each([
    "/api-keys",
    "/apikeys",
    "/api-docs",
    "/dashboard",
    "/",
    "/en/api-keys",
    "/audit-log",
  ])("uruchamia middleware i18n dla %s", (url) => {
    expect(matches(url)).toBe(true);
  });

  it.each([
    "/api",
    "/api/uploads",
    "/api/v1/organization",
    "/api/auth/sign-in/email",
    "/api/gato/devtools/stream",
    "/api/gato/devtools/session",
    "/_next/static/chunk.js",
    "/_vercel/insights",
  ])("pomija middleware i18n dla %s", (url) => {
    expect(matches(url)).toBe(false);
  });
});

describe("proxy.ts matcher: every page route reaches the proxy", () => {
  it("is the literal from spec D9", () => {
    expect(config.matcher).toEqual(["/((?!api(?:/|$)|_next/|_vercel).*)"]);
  });

  it.each([
    "/api",
    "/api/uploads",
    "/_next/static/x.js",
    "/_next/image",
    "/_next/webpack-hmr",
    "/_vercel/insights",
  ])("skips %s", (url) => {
    expect(matches(url)).toBe(false);
  });

  it.each([
    "/dashboard",
    "/en/dashboard/v1.2",
    "/logo.svg",
    "/robots.txt",
    "/favicon.ico",
    "/.well-known/apple-app-site-association",
    "/apidocs.json",
  ])("runs for %s, where the public-file check decides", (url) => {
    expect(matches(url)).toBe(true);
  });
});
