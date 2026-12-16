import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { testId } from "@/test/ids";
import { acceptInvitationSchema } from "../organization-invitation.schemas";

describe("acceptInvitationSchema", () => {
  it("accepts a well-formed invitation id", () => {
    const invitationId = testId("inv-1");

    const result = acceptInvitationSchema.safeParse({ invitationId });

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ invitationId });
  });

  it("lower-cases an upper-case invitation id", () => {
    expect(
      acceptInvitationSchema.parse({
        invitationId: "01A27925-0900-7000-8000-000000000000",
      }),
    ).toEqual({ invitationId: "01a27925-0900-7000-8000-000000000000" });
  });

  it.each([
    ["an empty object", {}],
    ["an empty id", { invitationId: "" }],
    ["a numeric id", { invitationId: 5 }],
    ["a null id", { invitationId: null }],
    ["a typical non-UUID id", { invitationId: "inv-1" }],
    ["a single character", { invitationId: "x" }],
    ["the id from the plan", { invitationId: "nie-istnieje" }],
    ["a cuid", { invitationId: "clx0d9k2b0000abcd12345678" }],
    ["128 characters", { invitationId: "x".repeat(128) }],
    ["a bare string", "inv-1"],
    ["null", null],
    ["undefined", undefined],
  ])("rejects %s", (_label, input) => {
    expect(acceptInvitationSchema.safeParse(input).success).toBe(false);
  });

  test.prop([fc.uuid()])(
    "any UUID parses to its lower-case form",
    (invitationId) => {
      expect(
        acceptInvitationSchema.parse({
          invitationId: invitationId.toUpperCase(),
        }),
      ).toEqual({ invitationId });
    },
  );
});
