import { beforeEach, describe, expect, it, vi } from "vitest";

const { requestHeaders } = vi.hoisted(() => ({
  requestHeaders: { current: new Headers() },
}));

vi.mock("next/headers", () => ({
  headers: async () => requestHeaders.current,
}));

import { getCspNonce } from "../csp-nonce";

describe("getCspNonce", () => {
  beforeEach(() => {
    requestHeaders.current = new Headers();
  });

  it("returns the x-nonce request header", async () => {
    requestHeaders.current = new Headers({ "x-nonce": "abc" });

    await expect(getCspNonce()).resolves.toBe("abc");
  });

  it("reads x-nonce, not the nonce inside the request policy", async () => {
    requestHeaders.current = new Headers({
      "content-security-policy": "script-src 'self' 'nonce-zzz'",
      "x-nonce": "abc",
    });

    await expect(getCspNonce()).resolves.toBe("abc");
  });

  it("returns undefined without the header", async () => {
    await expect(getCspNonce()).resolves.toBeUndefined();
  });

  it("returns undefined when only the request policy carries a nonce", async () => {
    requestHeaders.current = new Headers({
      "content-security-policy": "script-src 'self' 'nonce-zzz'",
    });

    await expect(getCspNonce()).resolves.toBeUndefined();
  });
});
