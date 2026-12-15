import { beforeEach, describe, expect, it, vi } from "vitest";

const { emitEvent, mockLogger, mockPrisma } = vi.hoisted(() => ({
  emitEvent: vi.fn(),
  mockLogger: {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
  mockPrisma: { member: { findFirst: vi.fn(), count: vi.fn() } },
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
  mockPrisma.member.count.mockResolvedValue(0);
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

describe("recordImpersonation started", () => {
  it("logs ids only and keeps the reason out of every logged argument", async () => {
    await recordImpersonation("started", session());

    expect(mockLogger.info).toHaveBeenCalledWith(
      "[AUTH] impersonation started",
      {
        actorUserId: "u-super",
        targetUserId: "u-target",
        organizationId: "org-a",
      },
    );
    expect(JSON.stringify(mockLogger.info.mock.calls)).not.toContain(
      "TICKET-42",
    );
    expect(JSON.stringify(mockLogger.error.mock.calls)).not.toContain(
      "TICKET-42",
    );
  });

  it("still passes the reason to the event payload", async () => {
    await recordImpersonation("started", session());

    expect(emitEvent).toHaveBeenCalledTimes(1);
    const payload = emitEvent.mock.calls[0]?.[2];
    expect(payload).toMatchObject({ reason: "TICKET-42" });
  });
});
