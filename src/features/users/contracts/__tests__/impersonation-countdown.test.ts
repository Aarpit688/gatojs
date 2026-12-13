import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { remainingMinutes } from "../impersonation-countdown";

const EXPIRES_AT = new Date("2026-12-12T12:30:00.000Z");

describe("remainingMinutes", () => {
  it.each([
    ["2026-12-12T12:00:00.000Z", 30],
    ["2026-12-12T12:00:00.001Z", 30],
    ["2026-12-12T12:00:30.000Z", 30],
    ["2026-12-12T12:00:59.999Z", 30],
    ["2026-12-12T12:01:00.000Z", 29],
    ["2026-12-12T12:24:00.000Z", 6],
    ["2026-12-12T12:24:59.000Z", 6],
    ["2026-12-12T12:25:00.000Z", 5],
    ["2026-12-12T12:25:30.000Z", 5],
    ["2026-12-12T12:26:00.000Z", 4],
    ["2026-12-12T12:29:00.000Z", 1],
    ["2026-12-12T12:29:59.000Z", 1],
    ["2026-12-12T12:29:59.999Z", 1],
  ])("with now %s there are %i minutes left, rounded up", (now, expected) => {
    expect(remainingMinutes(EXPIRES_AT, new Date(now))).toBe(expected);
  });

  it("is 0 exactly at the expiry", () => {
    expect(
      remainingMinutes(EXPIRES_AT, new Date("2026-12-12T12:30:00.000Z")),
    ).toBe(0);
  });

  it.each([
    "2026-12-12T12:30:00.001Z",
    "2026-12-12T12:31:00.000Z",
    "2026-12-12T13:30:00.000Z",
    "2027-01-01T00:00:00.000Z",
  ])("is 0, never negative, after the expiry (now %s)", (now) => {
    const result = remainingMinutes(EXPIRES_AT, new Date(now));
    expect(result).toBe(0);
    expect(Object.is(result, -0)).toBe(false);
  });

  test.prop([fc.integer({ min: 0, max: 480 })])(
    "whole minutes left are returned unchanged",
    (minutes) => {
      const now = new Date("2026-12-12T12:00:00.000Z");
      const expiresAt = new Date(now.getTime() + minutes * 60_000);
      expect(remainingMinutes(expiresAt, now)).toBe(minutes);
    },
  );

  test.prop([
    fc.integer({ min: 1, max: 480 }),
    fc.integer({ min: 1, max: 59_999 }),
  ])("a started minute counts as a whole one", (minutes, extraMilliseconds) => {
    const now = new Date("2026-12-12T12:00:00.000Z");
    const expiresAt = new Date(
      now.getTime() + (minutes - 1) * 60_000 + extraMilliseconds,
    );
    expect(remainingMinutes(expiresAt, now)).toBe(minutes);
  });

  test.prop([fc.integer({ min: 1, max: 10_000_000 })])(
    "never negative after the expiry",
    (secondsLate) => {
      const expiresAt = new Date("2026-12-12T12:30:00.000Z");
      const now = new Date(expiresAt.getTime() + secondsLate * 1000);
      expect(remainingMinutes(expiresAt, now)).toBe(0);
    },
  );
});
