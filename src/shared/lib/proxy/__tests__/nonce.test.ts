import { describe, expect, it } from "vitest";
import { createNonce } from "../nonce";

const BASE64_OF_16_BYTES = /^[A-Za-z0-9+/]{22}==$/;

describe("createNonce", () => {
  it("returns 16 random bytes in base64", () => {
    expect(createNonce()).toMatch(BASE64_OF_16_BYTES);
  });

  it("returns a different nonce on every call", () => {
    const first = createNonce();
    const second = createNonce();

    expect(first).toMatch(BASE64_OF_16_BYTES);
    expect(second).toMatch(BASE64_OF_16_BYTES);
    expect(second).not.toBe(first);
  });

  it("does not repeat across a hundred calls", () => {
    const nonces = new Set(Array.from({ length: 100 }, () => createNonce()));

    expect(nonces.size).toBe(100);
  });
});
