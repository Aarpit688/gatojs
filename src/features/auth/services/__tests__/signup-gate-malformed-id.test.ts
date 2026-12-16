import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockFindFirst } = vi.hoisted(() => ({ mockFindFirst: vi.fn() }));

vi.mock("@/shared/lib/prisma", () => ({
  prisma: { invitation: { findFirst: mockFindFirst } },
}));

import { enforceSignupPolicy } from "../signup-gate";

const INVALID_UUID_FROM_POSTGRES = new Error(
  'invalid input syntax for type uuid: "x"',
);

describe("enforceSignupPolicy with a malformed invitation id", () => {
  beforeEach(() => {
    mockFindFirst.mockReset();
    mockFindFirst.mockRejectedValue(INVALID_UUID_FROM_POSTGRES);
  });

  it.each(["x", "inv-1", "nie-istnieje", "clx0d9k2b0000abcd12345678"])(
    "refuses %j as sign-up disabled without a query",
    async (invitationId) => {
      await expect(
        enforceSignupPolicy({ email: "jan@example.com", invitationId }, false),
      ).rejects.toMatchObject({
        status: "FORBIDDEN",
        statusCode: 403,
        body: { code: "SIGNUP_DISABLED", message: "Sign-up is disabled" },
      });
      expect(mockFindFirst).not.toHaveBeenCalled();
    },
  );

  it("looks up an upper-case well-formed id", async () => {
    mockFindFirst.mockResolvedValue({
      id: "87590a0b-b019-8fe3-a98a-a0a463001a0d",
    });

    await expect(
      enforceSignupPolicy(
        {
          email: "jan@example.com",
          invitationId: "87590A0B-B019-8FE3-A98A-A0A463001A0D",
        },
        false,
      ),
    ).resolves.toBeUndefined();
    expect(mockFindFirst).toHaveBeenCalledTimes(1);
  });
});
