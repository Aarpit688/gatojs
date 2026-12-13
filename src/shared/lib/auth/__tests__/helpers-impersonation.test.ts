import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetSession, mockPrisma } = vi.hoisted(() => {
  const sessionRows = (args: {
    where?: { id?: string; token?: string };
  }): { impersonationReason: string | null } =>
    args.where?.id === "s-1" || args.where?.token === "tok-1"
      ? { impersonationReason: "TICKET-42" }
      : { impersonationReason: "OTHER-SESSION-REASON" };
  return {
    mockGetSession: vi.fn(),
    mockPrisma: {
      session: {
        findUnique: vi.fn(sessionRows),
        findUniqueOrThrow: vi.fn(sessionRows),
        findFirst: vi.fn(sessionRows),
        findFirstOrThrow: vi.fn(sessionRows),
      },
    },
  };
});

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers({ cookie: "session=abc" })),
}));
vi.mock("next-intl/server", () => ({ getLocale: vi.fn(async () => "pl") }));
vi.mock("@/i18n/routing", () => ({ redirect: vi.fn() }));
vi.mock("@/shared/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/shared/lib/auth", () => ({
  auth: { api: { getSession: mockGetSession } },
}));

import { getCurrentUserWithImpersonation } from "../helpers";

const EXPIRES_AT = new Date("2026-12-12T12:30:00.000Z");

function sessionOf(
  sessionRow: Record<string, unknown>,
  user: Record<string, unknown> = { id: "u-target", name: "Jan" },
) {
  mockGetSession.mockResolvedValue({
    user,
    session: { id: "s-1", token: "tok-1", ...sessionRow },
  });
}

describe("getCurrentUserWithImpersonation", () => {
  beforeEach(() => {
    mockGetSession.mockReset();
  });

  it("returns the actor, the expiry and the reason of an impersonating session", async () => {
    sessionOf({ impersonatedBy: "u-super", expiresAt: EXPIRES_AT });

    await expect(getCurrentUserWithImpersonation()).resolves.toEqual({
      user: { id: "u-target", name: "Jan" },
      impersonatedBy: "u-super",
      expiresAt: EXPIRES_AT,
      impersonationReason: "TICKET-42",
    });
  });

  it("returns the expiry as a Date when the session carries it as an ISO string", async () => {
    sessionOf({
      impersonatedBy: "u-super",
      expiresAt: "2026-12-12T12:30:00.000Z",
    });

    const result = await getCurrentUserWithImpersonation();

    expect(result.expiresAt).toBeInstanceOf(Date);
    expect(result.expiresAt?.toISOString()).toBe("2026-12-12T12:30:00.000Z");
  });

  it("returns a null reason for an impersonating session whose row has none", async () => {
    sessionOf({ impersonatedBy: "u-super", expiresAt: EXPIRES_AT });
    const nullReasonRow = (): { impersonationReason: string | null } => ({
      impersonationReason: null,
    });
    mockPrisma.session.findUnique.mockResolvedValueOnce(nullReasonRow());
    mockPrisma.session.findUniqueOrThrow.mockResolvedValueOnce(nullReasonRow());
    mockPrisma.session.findFirst.mockResolvedValueOnce(nullReasonRow());
    mockPrisma.session.findFirstOrThrow.mockResolvedValueOnce(nullReasonRow());

    const result = await getCurrentUserWithImpersonation();

    expect(result.impersonationReason).toBeNull();
  });

  it("never hands out a reason for a session that is not impersonating", async () => {
    sessionOf({ impersonatedBy: null, expiresAt: EXPIRES_AT });

    const result = await getCurrentUserWithImpersonation();

    expect(result.impersonatedBy).toBeNull();
    expect(result.impersonationReason).toBeNull();
  });

  it("treats a session without the impersonatedBy field as not impersonating, with no reason", async () => {
    sessionOf({ expiresAt: EXPIRES_AT });

    const result = await getCurrentUserWithImpersonation();

    expect(result.impersonatedBy).toBeNull();
    expect(result.impersonationReason).toBeNull();
  });

  it("returns an empty result without a session", async () => {
    mockGetSession.mockResolvedValue(null);

    await expect(getCurrentUserWithImpersonation()).resolves.toEqual({
      user: null,
      impersonatedBy: null,
      expiresAt: null,
      impersonationReason: null,
    });
  });

  it("takes the reason from the row of the session in use, not another one", async () => {
    mockGetSession.mockResolvedValue({
      user: { id: "u-target", name: "Jan" },
      session: {
        id: "s-9",
        token: "tok-9",
        impersonatedBy: "u-super",
        expiresAt: EXPIRES_AT,
      },
    });

    const result = await getCurrentUserWithImpersonation();

    expect(result.impersonationReason).toBe("OTHER-SESSION-REASON");
  });
});
