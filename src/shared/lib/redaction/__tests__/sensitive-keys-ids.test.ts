import { describe, expect, it } from "vitest";
import { fc, test } from "@fast-check/vitest";
import {
  isRedactedKey,
  isSensitiveKey,
  SENSITIVE_KEY_FRAGMENTS,
} from "@/shared/lib/redaction/sensitive-keys";

describe("isRedactedKey keeps identifiers readable", () => {
  it.each([
    "sessionId",
    "session_id",
    "SESSION-ID",
    "sessionIds",
    "apiKeyId",
    "api_key_id",
    "tokenId",
    "secretId",
    "privateKeyId",
    "purposeKey",
    "PURPOSE_KEY",
    "purpose-key",
    "organizationId",
    "id",
    "key",
  ])("does not redact %s", (key) => {
    expect(isRedactedKey(key)).toBe(false);
  });
});

describe("isRedactedKey still redacts secrets", () => {
  it.each([
    "session",
    "sessionid",
    "sessionToken",
    "apiKey",
    "api_key",
    "password",
    "masterKey",
    "hmacKey",
    "clientSecret",
    "authorization",
    "Set-Cookie",
    "invitationId",
    "invitation_id",
    "INVITATION-ID",
    "invitationIds",
  ])("redacts %s", (key) => {
    expect(isRedactedKey(key)).toBe(true);
  });
});

describe("isRedactedKey with extra keys", () => {
  it("lets an extra key override the identifier rule", () => {
    expect(isRedactedKey("sessionId", ["sessionId"])).toBe(true);
    expect(isRedactedKey("customerIbanId", ["iban"])).toBe(true);
  });

  it("lets an extra key override the non-secret key names", () => {
    expect(isRedactedKey("purposeKey", ["purpose"])).toBe(true);
  });

  it("does not redact an identifier when the extra key does not match", () => {
    expect(isRedactedKey("customerIbanId", ["pesel"])).toBe(false);
  });
});

describe("isSensitiveKey is unchanged", () => {
  it("still flags identifier-shaped keys", () => {
    expect(isSensitiveKey("sessionId")).toBe(true);
    expect(isSensitiveKey("apiKeyId")).toBe(true);
  });
});

describe("isRedactedKey properties", () => {
  const prefix = fc.stringMatching(/^[a-z]{0,6}$/);
  const fragment = fc.constantFrom(...SENSITIVE_KEY_FRAGMENTS);

  test.prop([prefix, fragment])(
    "a sensitive fragment followed by Id is readable",
    (head, word) => {
      expect(isRedactedKey(`${head}${word}Id`)).toBe(false);
    },
  );

  test.prop([prefix, fragment])(
    "a sensitive fragment on its own is redacted",
    (head, word) => {
      expect(isRedactedKey(`${head}${word}`)).toBe(true);
    },
  );
});
