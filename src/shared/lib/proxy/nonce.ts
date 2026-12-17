const NONCE_BYTES = 16;

export const NONCE_HEADER = "x-nonce";

export function createNonce(): string {
  return Buffer.from(
    crypto.getRandomValues(new Uint8Array(NONCE_BYTES)),
  ).toString("base64");
}
