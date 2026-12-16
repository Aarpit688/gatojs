import { testId } from "@/test/ids";
import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { startImpersonationSchema } from "../user-impersonation.schemas";

function firstMessage(result: {
  success: boolean;
  error?: { issues: { message: string }[] };
}): string | undefined {
  return result.error?.issues[0]?.message;
}

describe("startImpersonationSchema", () => {
  it("trims the reason and keeps the user id", () => {
    expect(
      startImpersonationSchema.parse({
        userId: testId("u-target"),
        reason: "  TICKET-42  ",
      }),
    ).toEqual({ userId: testId("u-target"), reason: "TICKET-42" });
  });

  it.each(["", "   ", "\t\n "])(
    "rejects the blank reason %j with users.reason-required",
    (reason) => {
      const result = startImpersonationSchema.safeParse({
        userId: testId("u-target"),
        reason,
      });

      expect(result.success).toBe(false);
      expect(firstMessage(result)).toBe("users.reason-required");
    },
  );

  it("accepts a reason of exactly 500 characters", () => {
    expect(
      startImpersonationSchema.safeParse({
        userId: testId("u-target"),
        reason: "a".repeat(500),
      }).success,
    ).toBe(true);
  });

  it("rejects a reason of 501 characters with users.reason-too-long", () => {
    const result = startImpersonationSchema.safeParse({
      userId: testId("u-target"),
      reason: "a".repeat(501),
    });

    expect(result.success).toBe(false);
    expect(firstMessage(result)).toBe("users.reason-too-long");
  });

  it("measures the length after trimming", () => {
    const result = startImpersonationSchema.safeParse({
      userId: testId("u-target"),
      reason: ` ${"a".repeat(500)} `,
    });

    expect(result.success).toBe(true);
  });

  it("rejects an empty userId", () => {
    expect(
      startImpersonationSchema.safeParse({ userId: "", reason: "TICKET-1" })
        .success,
    ).toBe(false);
  });

  it("rejects a missing userId, a missing reason and a non-string reason", () => {
    expect(
      startImpersonationSchema.safeParse({ reason: "TICKET-1" }).success,
    ).toBe(false);
    expect(
      startImpersonationSchema.safeParse({ userId: testId("u-target") })
        .success,
    ).toBe(false);
    expect(
      startImpersonationSchema.safeParse({
        userId: testId("u-target"),
        reason: 7,
      }).success,
    ).toBe(false);
  });

  test.prop([
    fc.string({ minLength: 1, maxLength: 500 }).filter((s) => s.trim() !== ""),
  ])(
    "a non-blank reason up to 500 characters parses to its trimmed form",
    (reason) => {
      const parsed = startImpersonationSchema.parse({
        userId: testId("u"),
        reason,
      });

      expect(parsed.reason).toBe(reason.trim());
      expect(parsed.reason.length).toBeGreaterThan(0);
      expect(parsed.reason.length).toBeLessThanOrEqual(500);
    },
  );

  test.prop([fc.string({ minLength: 501, maxLength: 800 })])(
    "a string that is still over 500 characters after trimming is rejected as too long",
    (reason) => {
      fc.pre(reason.trim().length > 500);

      const result = startImpersonationSchema.safeParse({
        userId: testId("u"),
        reason,
      });

      expect(result.success).toBe(false);
      expect(firstMessage(result)).toBe("users.reason-too-long");
    },
  );

  test.prop([fc.string({ maxLength: 40 }).filter((s) => s.trim() === "")])(
    "any blank string is rejected as required",
    (reason) => {
      const result = startImpersonationSchema.safeParse({
        userId: testId("u"),
        reason,
      });

      expect(result.success).toBe(false);
      expect(firstMessage(result)).toBe("users.reason-required");
    },
  );
});
