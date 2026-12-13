import { beforeEach, describe, expect, it, vi } from "vitest";

const { emitEvent, mockLogger, mockPrisma } = vi.hoisted(() => ({
  emitEvent: vi.fn(),
  mockLogger: {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
  mockPrisma: { member: { findFirst: vi.fn() } },
}));

vi.mock("@/shared/lib/events/emit-event", () => ({ emitEvent }));
vi.mock("@/shared/lib/logger", () => ({ logger: mockLogger }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: mockPrisma }));

import { recordImpersonation } from "../impersonation-emit";

function session(overrides: Record<string, unknown> = {}) {
  return {
    id: "s-1",
    userId: "u-target",
    impersonatedBy: "u-super",
    impersonationReason: "TICKET-42",
    activeOrganizationId: "org-a",
    createdAt: new Date("2026-12-13T10:00:00.000Z"),
    expiresAt: new Date("2026-12-13T10:30:00.000Z"),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  emitEvent.mockResolvedValue(undefined);
  mockPrisma.member.findFirst.mockResolvedValue(null);
});

describe("recordImpersonation without an active organization", () => {
  it.each([["started"], ["stopped"]] as const)(
    "emits nothing for %s and logs the skipped event with phase and session id",
    async (phase) => {
      await recordImpersonation(phase, session({ activeOrganizationId: null }));

      expect(emitEvent).not.toHaveBeenCalled();
      expect(mockLogger.error).toHaveBeenCalledTimes(1);
      expect(mockLogger.error).toHaveBeenCalledWith(
        "[AUTH] impersonation event skipped",
        { phase, sessionId: "s-1", reason: "no active organization" },
      );
    },
  );
});
