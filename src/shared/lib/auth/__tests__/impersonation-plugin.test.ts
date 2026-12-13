import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getAuthoritativeSessionFromCtx, emitEvent, mockLogger, mockPrisma } =
  vi.hoisted(() => ({
    getAuthoritativeSessionFromCtx: vi.fn(),
    emitEvent: vi.fn(),
    mockLogger: {
      error: vi.fn(),
      warn: vi.fn(),
      info: vi.fn(),
      debug: vi.fn(),
    },
    mockPrisma: {
      member: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
      },
    },
  }));

vi.mock("better-auth/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("better-auth/api")>()),
  getAuthoritativeSessionFromCtx,
}));
vi.mock("@/shared/lib/events/emit-event", () => ({ emitEvent }));
vi.mock("@/shared/lib/logger", () => ({ logger: mockLogger }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: mockPrisma }));

import { impersonationPlugin } from "../impersonation-plugin";

interface Hook {
  matcher: (context: { path?: string }) => boolean;
  handler: (ctx: Record<string, unknown>) => Promise<unknown>;
}

const STOP_PATH = "/admin/stop-impersonating";
const NOW = new Date("2026-12-13T10:02:00.000Z");

function beforeHooks(): Hook[] {
  const hooks = impersonationPlugin.hooks as unknown as {
    before?: Hook[];
    after?: Hook[];
  };
  return hooks.before ?? [];
}

function stopSession(overrides: Record<string, unknown> = {}) {
  return {
    session: {
      id: "s-1",
      userId: "u-target",
      impersonatedBy: "u-super",
      impersonationReason: "TICKET-42",
      activeOrganizationId: "org-a",
      createdAt: new Date("2026-12-13T10:00:00.000Z"),
      expiresAt: new Date("2026-12-13T10:30:00.000Z"),
      ...overrides,
    },
    user: { id: "u-target", role: "user" },
  };
}

async function runStop(path: string = STOP_PATH) {
  const matching = beforeHooks().filter((hook) => hook.matcher({ path }));
  const results: unknown[] = [];
  for (const hook of matching) {
    results.push(
      await hook.handler({
        path,
        body: {},
        headers: new Headers(),
        context: {},
      }),
    );
  }
  return results;
}

function infoLines(message: string) {
  return mockLogger.info.mock.calls.filter((call) => call[0] === message);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  emitEvent.mockResolvedValue(undefined);
  getAuthoritativeSessionFromCtx.mockResolvedValue(stopSession());
  mockPrisma.member.findFirst.mockResolvedValue(null);
  mockPrisma.member.findUnique.mockResolvedValue(null);
  mockPrisma.member.findMany.mockResolvedValue([]);
  mockPrisma.member.count.mockResolvedValue(0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("impersonationPlugin", () => {
  it("has the id gato-impersonation", () => {
    expect(impersonationPlugin.id).toBe("gato-impersonation");
  });

  it("registers a before hook for /admin/stop-impersonating only", () => {
    const matches = (path: string | undefined) =>
      beforeHooks().filter((hook) => hook.matcher({ path })).length;

    expect(matches(STOP_PATH)).toBe(1);
    expect(matches("/admin/impersonate-user")).toBe(0);
    expect(matches("/admin/list-users")).toBe(0);
    expect(matches("/sign-out")).toBe(0);
    expect(matches(undefined)).toBe(0);
  });
});

describe("the stop hook on /admin/stop-impersonating", () => {
  it("emits users.impersonation-stopped once with a 120 second duration for a session created 120 seconds earlier", async () => {
    await runStop();

    expect(emitEvent).toHaveBeenCalledTimes(1);
    const [origin, name, payload] = emitEvent.mock.calls[0] ?? [];
    expect(name).toBe("users.impersonation-stopped");
    expect(origin).toMatchObject({
      organizationId: "org-a",
      actorUserId: "u-super",
    });
    expect(payload).toEqual({
      targetUserId: "u-target",
      sessionId: "s-1",
      durationSeconds: 120,
      endedBy: "actor",
    });
  });

  it("rounds the duration down to whole seconds", async () => {
    getAuthoritativeSessionFromCtx.mockResolvedValue(
      stopSession({ createdAt: new Date("2026-12-13T10:00:00.001Z") }),
    );

    await runStop();

    expect(emitEvent.mock.calls[0]?.[2]).toMatchObject({
      durationSeconds: 119,
    });
  });

  it("writes the [AUTH] impersonation stopped line with ids and the duration", async () => {
    await runStop();

    const lines = infoLines("[AUTH] impersonation stopped");
    expect(lines).toHaveLength(1);
    expect(lines[0]?.[1]).toMatchObject({
      actorUserId: "u-super",
      targetUserId: "u-target",
      organizationId: "org-a",
      durationSeconds: 120,
    });
  });

  it("reads the session through the authoritative lookup", async () => {
    await runStop();

    expect(getAuthoritativeSessionFromCtx).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["null impersonatedBy", { impersonatedBy: null }],
    ["no impersonatedBy", { impersonatedBy: undefined }],
  ])(
    "emits nothing for a normal session with %s",
    async (_label, overrides) => {
      getAuthoritativeSessionFromCtx.mockResolvedValue(stopSession(overrides));

      await expect(runStop()).resolves.toBeDefined();

      expect(emitEvent).not.toHaveBeenCalled();
      expect(infoLines("[AUTH] impersonation stopped")).toHaveLength(0);
    },
  );

  it("emits nothing and does not throw when there is no session", async () => {
    getAuthoritativeSessionFromCtx.mockResolvedValue(null);

    await expect(runStop()).resolves.toBeDefined();

    expect(emitEvent).not.toHaveBeenCalled();
  });

  it("emits nothing and logs an error for a session without an active organization", async () => {
    getAuthoritativeSessionFromCtx.mockResolvedValue(
      stopSession({ activeOrganizationId: null }),
    );

    await runStop();

    expect(emitEvent).not.toHaveBeenCalled();
    expect(mockLogger.error).toHaveBeenCalled();
  });

  it("a failing emitEvent is logged and does not stop the sign-out", async () => {
    emitEvent.mockRejectedValue(new Error("bus down"));

    await expect(runStop()).resolves.toBeDefined();

    expect(mockLogger.error).toHaveBeenCalled();
  });

  it("lets the stop proceed, emits nothing and logs one error when the session lookup rejects", async () => {
    const failure = new Error("session lookup down");
    getAuthoritativeSessionFromCtx.mockRejectedValue(failure);

    await expect(runStop()).resolves.toBeDefined();

    expect(emitEvent).not.toHaveBeenCalled();
    expect(mockLogger.error).toHaveBeenCalledTimes(1);
    expect(mockLogger.error).toHaveBeenCalledWith(
      "[AUTH] impersonation stop hook failed",
      { error: failure },
    );
  });

  it("emits nothing and logs no error when there is no session", async () => {
    getAuthoritativeSessionFromCtx.mockResolvedValue(null);

    await runStop();

    expect(emitEvent).not.toHaveBeenCalled();
    expect(mockLogger.error).not.toHaveBeenCalled();
  });

  it("does nothing on other paths", async () => {
    await runStop("/admin/impersonate-user");
    await runStop("/sign-out");

    expect(getAuthoritativeSessionFromCtx).not.toHaveBeenCalled();
    expect(emitEvent).not.toHaveBeenCalled();
  });
});
