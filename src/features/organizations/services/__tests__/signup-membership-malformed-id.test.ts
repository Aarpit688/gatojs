import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    organization: { findFirst: vi.fn(), create: vi.fn() },
    invitation: { findFirst: vi.fn(), update: vi.fn() },
    member: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/shared/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/server-registry.generated", () => ({
  gatoConfig: {},
  auditSinks: [],
  moduleEvents: [],
  moduleSubscribers: [],
}));

import { resolveSignupMembership } from "../signup-membership";

describe("resolveSignupMembership with a malformed invitation id", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.invitation.findFirst.mockRejectedValue(
      new Error('invalid input syntax for type uuid: "x"'),
    );
    mockPrisma.organization.findFirst.mockResolvedValue({
      id: "719a194e-52a8-8262-83d5-f2cd1349ae54",
    });
  });

  it.each([true, false])(
    'MULTI_ORG=%s: refuses "x" as an invalid invitation without a query',
    async (multiOrg) => {
      await expect(
        resolveSignupMembership({
          multiOrg,
          invitationId: "x",
          userName: "Ala",
          email: "ala@example.com",
        }),
      ).rejects.toMatchObject({
        status: "FORBIDDEN",
        statusCode: 403,
        body: {
          code: "INVITATION_INVALID",
          message: "The invitation is invalid or has expired",
        },
      });
      expect(mockPrisma.invitation.findFirst).not.toHaveBeenCalled();
      expect(mockPrisma.organization.findFirst).not.toHaveBeenCalled();
    },
  );

  it.each(["inv-1", "nie-istnieje", "clx0d9k2b0000abcd12345678"])(
    "refuses %j the same way",
    async (invitationId) => {
      await expect(
        resolveSignupMembership({
          multiOrg: true,
          invitationId,
          userName: "Ala",
          email: "ala@example.com",
        }),
      ).rejects.toMatchObject({
        statusCode: 403,
        body: { code: "INVITATION_INVALID" },
      });
      expect(mockPrisma.invitation.findFirst).not.toHaveBeenCalled();
    },
  );
});
