const BYTE_COUNT = 16;
const TIMESTAMP_BYTES = 6;

type IdSource = {
  now?: () => number;
  random?: (bytes: Uint8Array) => Uint8Array;
};

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export function newId(source: IdSource = {}): string {
  const now = source.now ?? Date.now;
  const random =
    source.random ?? ((bytes: Uint8Array) => crypto.getRandomValues(bytes));
  const bytes = random(new Uint8Array(BYTE_COUNT));
  let milliseconds = now();
  for (let index = TIMESTAMP_BYTES - 1; index >= 0; index -= 1) {
    bytes[index] = milliseconds % 256;
    milliseconds = Math.floor(milliseconds / 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = toHex(bytes);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
