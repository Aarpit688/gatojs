import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fc, test } from "@fast-check/vitest";
import { newId } from "../new-id";
import { newId as newIdFromIndex } from "..";

const UUID_V7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const fromBytes = (source: Uint8Array) => (bytes: Uint8Array) => {
  bytes.forEach((_, index) => {
    bytes[index] = source[index % source.length];
  });
  return bytes;
};

const MAX_MILLISECONDS = 2 ** 48 - 1;

describe("newId", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("encodes the timestamp, version 7 and the variant with zero random bits", () => {
    expect(
      newId({ now: () => 1797328800000, random: (bytes) => bytes.fill(0) }),
    ).toBe("01a27925-0900-7000-8000-000000000000");
  });

  it("keeps the version and variant bits when every random bit is set", () => {
    expect(
      newId({ now: () => 1797328800000, random: (bytes) => bytes.fill(255) }),
    ).toBe("01a27925-0900-7fff-bfff-ffffffffffff");
  });

  it("uses the current time when no clock is given", () => {
    vi.useFakeTimers({ now: 1797328800000, toFake: ["Date"] });
    expect(newId({ random: (bytes) => bytes.fill(0) })).toBe(
      "01a27925-0900-7000-8000-000000000000",
    );
  });

  it("uses the given clock with default random bits", () => {
    expect(newId({ now: () => 1797328800000 })).toMatch(
      /^01a27925-0900-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("encodes the zero timestamp as a zero prefix", () => {
    expect(newId({ now: () => 0, random: (bytes) => bytes.fill(0) })).toBe(
      "00000000-0000-7000-8000-000000000000",
    );
  });

  it("encodes the largest 48-bit timestamp", () => {
    expect(
      newId({ now: () => MAX_MILLISECONDS, random: (bytes) => bytes.fill(0) }),
    ).toBe("ffffffff-ffff-7000-8000-000000000000");
  });

  it("returns two different well-formed ids on two default calls", () => {
    const first = newId();
    const second = newId();
    expect(first).toMatch(UUID_V7);
    expect(second).toMatch(UUID_V7);
    expect(first).not.toBe(second);
  });

  it("is re-exported from the ids index", () => {
    expect(
      newIdFromIndex({
        now: () => 1797328800000,
        random: (bytes) => bytes.fill(0),
      }),
    ).toBe("01a27925-0900-7000-8000-000000000000");
  });

  test.prop([
    fc.integer({ min: 0, max: MAX_MILLISECONDS }),
    fc.uint8Array({ minLength: 16, maxLength: 16 }),
  ])(
    "any timestamp and random bytes give a lower-case UUIDv7",
    (now, random) => {
      expect(newId({ now: () => now, random: fromBytes(random) })).toMatch(
        UUID_V7,
      );
    },
  );

  test.prop([
    fc.integer({ min: 0, max: MAX_MILLISECONDS - 1 }),
    fc.integer({ min: 1, max: MAX_MILLISECONDS }),
    fc.uint8Array({ minLength: 16, maxLength: 16 }),
    fc.uint8Array({ minLength: 16, maxLength: 16 }),
  ])(
    "an earlier timestamp sorts before a later one whatever the random bits",
    (base, offset, firstRandom, secondRandom) => {
      const earlier = base;
      const later = Math.min(base + offset, MAX_MILLISECONDS);
      fc.pre(earlier < later);
      const first = newId({
        now: () => earlier,
        random: fromBytes(firstRandom),
      });
      const second = newId({
        now: () => later,
        random: fromBytes(secondRandom),
      });
      expect(first < second).toBe(true);
    },
  );

  it("stays worker-safe: no Next, next-intl or React import", () => {
    const source = readFileSync(join(__dirname, "..", "new-id.ts"), "utf8");
    expect(source).not.toMatch(/from "next(\/|")/);
    expect(source).not.toMatch(/from "next-intl/);
    expect(source).not.toMatch(/from "react/);
    expect(source).not.toMatch(/["']use (client|server)["']/);
  });
});
