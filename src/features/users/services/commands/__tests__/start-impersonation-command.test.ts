// @vitest-environment node
import { testId } from "@/test/ids";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockPrisma,
  mockGetSession,
  mockGetOrgContext,
  mockImpersonateUser,
  mockForwardAuthCookies,
  mockDefaultOrganization,
  mockEnv,
  scopeSeen,
} = vi.hoisted(() => ({
  mockPrisma: {
    user: { findUnique: vi.fn(), findFirst: vi.fn() },
    session: { create: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
    member: { findFirst: vi.fn() },
  },
  mockGetSession: vi.fn(),
  mockGetOrgContext: vi.fn(),
  mockImpersonateUser: vi.fn(),
  mockForwardAuthCookies: vi.fn(),
  mockDefaultOrganization: vi.fn(),
  mockEnv: { ADMIN_IMPERSONATION: false },
  scopeSeen: [] as (string | undefined)[],
}));

vi.mock("@/env", () => ({ env: mockEnv }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/shared/lib/auth", () => ({
  auth: {
    api: { getSession: mockGetSession, impersonateUser: mockImpersonateUser },
    options: { secondaryStorage: undefined },
  },
}));
vi.mock("@/shared/lib/auth/org-context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/lib/auth/org-context")>()),
  getOrgContext: () => mockGetOrgContext(),
}));
vi.mock("@/shared/lib/auth/forward-auth-cookies", () => ({
  forwardAuthCookies: mockForwardAuthCookies,
}));
vi.mock(
  "@/features/organizations/services/queries/default-organization-query",
  () => ({ getDefaultActiveOrganizationId: mockDefaultOrganization }),
);
vi.mock("@/shared/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers({ cookie: "request=1" })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock(
  "next-intl/server",
  async () =>
    (await import("./users-translations-double")).nextIntlServerDouble,
);
vi.mock("@/i18n/routing", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));
vi.mock("@/server-registry.generated", () => ({
  gatoConfig: {},
  auditSinks: [],
  moduleCommandHooks: [],
  moduleEvents: [],
  moduleSubscribers: [],
}));

import { logger } from "@/shared/lib/logger";
import { readImpersonationStart } from "@/shared/lib/auth/impersonation-start-scope";
import { startImpersonationCommand } from "../start-impersonation-command";
import {
  ADMIN_CONTEXT,
  LOCALES,
  MEMBER_CONTEXT,
  ORG_ID,
  SERVICE_MODE_RESULTS,
  SUPERADMIN_MEMBER_CONTEXT,
  SUPERADMIN_SERVICE_CONTEXT,
} from "./account-command-fixtures";
import { translationState } from "./users-translations-double";

const NOT_IMPERSONATING = { impersonatedBy: null } as const;

const SUPERADMIN = {
  ...SUPERADMIN_SERVICE_CONTEXT,
  ...NOT_IMPERSONATING,
};
const SUPERADMIN_OF_ORG = {
  ...SUPERADMIN_MEMBER_CONTEXT,
  ...NOT_IMPERSONATING,
};
const ADMIN = { ...ADMIN_CONTEXT, ...NOT_IMPERSONATING };
const MEMBER = { ...MEMBER_CONTEXT, ...NOT_IMPERSONATING };

const CONFIRMATION = { serviceModeConfirmed: true, organizationId: ORG_ID };

const TARGET_ROW = (role: string) => ({
  id: testId("u-target"),
  email: "target@example.com",
  name: "Target",
  role,
  banned: false,
  banExpires: null,
});

const START_RESPONSE_HEADERS = new Headers({
  "set-cookie": "better-auth.session_token=abc; Path=/; HttpOnly",
});

const NO_ORGANIZATION = {
  pl: {
    success: false,
    code: "users.impersonation-no-organization",
    error:
      "To konto nie należy do żadnej organizacji, więc nie można się pod nie podszyć",
  },
  en: {
    success: false,
    code: "users.impersonation-no-organization",
    error: "This account has no organization, so you cannot sign in as it",
  },
} as const;

const REASON_REQUIRED = {
  pl: { success: false, code: "users.reason-required", error: "Podaj powód" },
  en: {
    success: false,
    code: "users.reason-required",
    error: "Enter a reason",
  },
} as const;

const REASON_TOO_LONG = {
  pl: {
    success: false,
    code: "users.reason-too-long",
    error: "Powód może mieć najwyżej 500 znaków",
  },
  en: {
    success: false,
    code: "users.reason-too-long",
    error: "The reason can have at most 500 characters",
  },
} as const;

const START_FAILED = {
  pl: {
    success: false,
    code: "users.impersonation-start-failed",
    error: "Nie udało się zalogować jako ten użytkownik",
  },
  en: {
    success: false,
    code: "users.impersonation-start-failed",
    error: "Could not sign in as this user",
  },
} as const;

const DENIED = {
  pl: { success: false, code: "core.denied", error: "Brak uprawnień" },
  en: {
    success: false,
    code: "core.denied",
    error: "You do not have permission",
  },
} as const;

const IMPERSONATING = {
  pl: {
    success: false,
    code: "core.impersonation-blocked",
    error:
      "Ta czynność jest niedostępna, gdy działasz jako inny użytkownik. Wróć najpierw do własnego konta.",
  },
  en: {
    success: false,
    code: "core.impersonation-blocked",
    error:
      "This action is not available while you act as another user. Return to your own account first.",
  },
} as const;

const SELF = {
  pl: {
    success: false,
    code: "users.self",
    error: "Nie możesz wykonać tej akcji na własnym koncie",
  },
  en: {
    success: false,
    code: "users.self",
    error: "You cannot do this to your own account",
  },
} as const;

const NOT_FOUND = {
  pl: {
    success: false,
    code: "users.user-not-found",
    error: "Nie znaleziono użytkownika",
  },
  en: {
    success: false,
    code: "users.user-not-found",
    error: "User not found",
  },
} as const;

function signIn(context: Record<string, unknown>, targetRole = "user") {
  mockGetOrgContext.mockResolvedValue(context);
  mockGetSession.mockResolvedValue({
    user: { id: context.userId, role: context.userRole },
    session: {},
  });
  mockPrisma.user.findUnique.mockResolvedValue(TARGET_ROW(targetRole));
}

function expectNothingStarted() {
  expect(mockImpersonateUser).not.toHaveBeenCalled();
  expect(mockForwardAuthCookies).not.toHaveBeenCalled();
  expect(mockPrisma.session.create).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.clearAllMocks();
  scopeSeen.length = 0;
  translationState.locale = "pl";
  translationState.reject = false;
  mockEnv.ADMIN_IMPERSONATION = false;
  mockDefaultOrganization.mockResolvedValue(testId("org-a"));
  mockImpersonateUser.mockImplementation(async () => {
    scopeSeen.push(readImpersonationStart()?.reason);
    return { headers: START_RESPONSE_HEADERS, response: { user: {} } };
  });
  signIn(SUPERADMIN);
});

describe("users.start-impersonation: success", () => {
  it("a superadmin in confirmed service mode starts on a user: result, scoped reason, cookies forwarded", async () => {
    const result = await startImpersonationCommand(
      { userId: testId("u-target"), reason: "TICKET-42" },
      CONFIRMATION,
    );

    expect(result).toEqual({
      success: true,
      data: { userId: testId("u-target") },
    });
    expect(mockImpersonateUser).toHaveBeenCalledTimes(1);
    expect(mockImpersonateUser).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { userId: testId("u-target") },
        returnHeaders: true,
      }),
    );
    expect(scopeSeen).toEqual(["TICKET-42"]);
    expect(mockForwardAuthCookies).toHaveBeenCalledTimes(1);
    expect(mockForwardAuthCookies).toHaveBeenCalledWith(START_RESPONSE_HEADERS);
    expect(readImpersonationStart()).toBeUndefined();
  });

  it("a superadmin who is a member of the organization starts without any confirmation", async () => {
    signIn(SUPERADMIN_OF_ORG);

    const result = await startImpersonationCommand({
      userId: testId("u-target"),
      reason: "TICKET-42",
    });

    expect(result).toEqual({
      success: true,
      data: { userId: testId("u-target") },
    });
  });

  it("the reason is trimmed before it enters the scope", async () => {
    await startImpersonationCommand(
      { userId: testId("u-target"), reason: "  TICKET-42  " },
      CONFIRMATION,
    );

    expect(scopeSeen).toEqual(["TICKET-42"]);
  });

  it("a superadmin may start on an admin target", async () => {
    signIn(SUPERADMIN, "admin");

    await expect(
      startImpersonationCommand(
        { userId: testId("u-target"), reason: "TICKET-1" },
        CONFIRMATION,
      ),
    ).resolves.toEqual({ success: true, data: { userId: testId("u-target") } });
  });

  it("an admin with ADMIN_IMPERSONATION on starts on a user", async () => {
    mockEnv.ADMIN_IMPERSONATION = true;
    signIn(ADMIN);

    await expect(
      startImpersonationCommand({
        userId: testId("u-target"),
        reason: "TICKET-1",
      }),
    ).resolves.toEqual({ success: true, data: { userId: testId("u-target") } });
    expect(mockImpersonateUser).toHaveBeenCalledTimes(1);
  });

  it("a reason of exactly 500 characters succeeds", async () => {
    const result = await startImpersonationCommand(
      { userId: testId("u-target"), reason: "a".repeat(500) },
      CONFIRMATION,
    );

    expect(result).toEqual({
      success: true,
      data: { userId: testId("u-target") },
    });
    expect(scopeSeen).toEqual(["a".repeat(500)]);
  });
});

describe("users.start-impersonation: reason validation", () => {
  it.each(LOCALES)(
    "an empty reason gives users.reason-required in %s and starts nothing",
    async (locale) => {
      translationState.locale = locale;

      const result = await startImpersonationCommand(
        { userId: testId("u-target"), reason: "" },
        CONFIRMATION,
      );

      expect(result).toEqual(REASON_REQUIRED[locale]);
      expectNothingStarted();
    },
  );

  it.each(LOCALES)(
    "a whitespace-only reason gives users.reason-required in %s and starts nothing",
    async (locale) => {
      translationState.locale = locale;

      const result = await startImpersonationCommand(
        { userId: testId("u-target"), reason: "   " },
        CONFIRMATION,
      );

      expect(result).toEqual(REASON_REQUIRED[locale]);
      expectNothingStarted();
    },
  );

  it.each(LOCALES)(
    "a reason of 501 characters gives users.reason-too-long in %s and starts nothing",
    async (locale) => {
      translationState.locale = locale;

      const result = await startImpersonationCommand(
        { userId: testId("u-target"), reason: "a".repeat(501) },
        CONFIRMATION,
      );

      expect(result).toEqual(REASON_TOO_LONG[locale]);
      expectNothingStarted();
    },
  );

  it.each([
    [{}],
    [{ userId: testId("u-target") }],
    [{ reason: "TICKET-1" }],
    [{ userId: "", reason: "TICKET-1" }],
    [{ userId: 7, reason: "TICKET-1" }],
    [{ userId: testId("u-target"), reason: 7 }],
    [null],
    [testId("u-target")],
    [undefined],
  ])(
    "invalid input %j gives core.invalid-input and starts nothing",
    async (input) => {
      const result = await startImpersonationCommand(input, CONFIRMATION);

      expect(result).toMatchObject({
        success: false,
        code: "core.invalid-input",
      });
      expectNothingStarted();
    },
  );

  it("an input without a userId is core.invalid-input with the Polish text", async () => {
    const result = await startImpersonationCommand(
      { reason: "TICKET-1" },
      CONFIRMATION,
    );

    expect(result).toEqual({
      success: false,
      code: "core.invalid-input",
      error: "Nieprawidłowe dane",
    });
  });
});

describe("users.start-impersonation: who may start", () => {
  it.each(LOCALES)(
    "an admin with ADMIN_IMPERSONATION off gets core.denied in %s",
    async (locale) => {
      translationState.locale = locale;
      signIn(ADMIN);

      const result = await startImpersonationCommand({
        userId: testId("u-target"),
        reason: "TICKET-1",
      });

      expect(result).toEqual(DENIED[locale]);
      expectNothingStarted();
    },
  );

  it("an admin with ADMIN_IMPERSONATION on is denied on an admin target", async () => {
    mockEnv.ADMIN_IMPERSONATION = true;
    signIn(ADMIN, "admin");

    const result = await startImpersonationCommand({
      userId: testId("u-target"),
      reason: "TICKET-1",
    });

    expect(result).toEqual(DENIED.pl);
    expectNothingStarted();
  });

  it.each([
    ["superadmin", false, SUPERADMIN],
    ["superadmin", true, SUPERADMIN],
    ["admin", true, ADMIN],
    ["admin", false, ADMIN],
  ] as const)(
    "a %s is denied on a superadmin target (ADMIN_IMPERSONATION=%s)",
    async (_label, flag, context) => {
      mockEnv.ADMIN_IMPERSONATION = flag;
      signIn(context, "superadmin");

      const result = await startImpersonationCommand(
        { userId: testId("u-target"), reason: "TICKET-1" },
        CONFIRMATION,
      );

      expect(result).toEqual(DENIED.pl);
      expectNothingStarted();
    },
  );

  it.each([false, true])(
    "an organization member who is not a global admin is denied (ADMIN_IMPERSONATION=%s)",
    async (flag) => {
      mockEnv.ADMIN_IMPERSONATION = flag;
      signIn(MEMBER);

      const result = await startImpersonationCommand({
        userId: testId("u-target"),
        reason: "TICKET-1",
      });

      expect(result).toEqual(DENIED.pl);
      expectNothingStarted();
    },
  );

  it("an unreadable session starts nothing", async () => {
    mockGetOrgContext.mockRejectedValue(new Error("NEXT_REDIRECT"));

    const outcome = await startImpersonationCommand(
      { userId: testId("u-target"), reason: "TICKET-1" },
      CONFIRMATION,
    ).then(
      (result) => result,
      () => ({ success: false }),
    );

    expect(outcome.success).toBe(false);
    expectNothingStarted();
  });
});

describe("users.start-impersonation: refusals before the start", () => {
  it.each(LOCALES)(
    "a target without any organization gives users.impersonation-no-organization in %s and starts nothing",
    async (locale) => {
      translationState.locale = locale;
      mockDefaultOrganization.mockResolvedValue(null);

      const result = await startImpersonationCommand(
        { userId: testId("u-target"), reason: "TICKET-1" },
        CONFIRMATION,
      );

      expect(result).toEqual(NO_ORGANIZATION[locale]);
      expect(mockDefaultOrganization).toHaveBeenCalledWith(testId("u-target"));
      expectNothingStarted();
    },
  );

  it.each(LOCALES)(
    "a start inside an impersonation session gives core.impersonation-blocked in %s, even when the cached session says nothing",
    async (locale) => {
      translationState.locale = locale;
      signIn({ ...ADMIN, impersonatedBy: testId("u-super") }, "user");
      mockEnv.ADMIN_IMPERSONATION = true;
      mockGetSession.mockResolvedValue({
        user: { id: testId("a1"), role: "admin" },
        session: {},
      });

      const result = await startImpersonationCommand({
        userId: testId("u-target"),
        reason: "TICKET-1",
      });

      expect(result).toEqual(IMPERSONATING[locale]);
      expectNothingStarted();
    },
  );

  it("a chained start is refused before the target is even read", async () => {
    signIn({ ...ADMIN, impersonatedBy: testId("u-super") });
    mockEnv.ADMIN_IMPERSONATION = true;

    await startImpersonationCommand({
      userId: testId("u-target"),
      reason: "TICKET-1",
    });

    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    expect(mockDefaultOrganization).not.toHaveBeenCalled();
  });

  it.each(LOCALES)(
    "starting on the actor's own id gives users.self in %s",
    async (locale) => {
      translationState.locale = locale;
      mockPrisma.user.findUnique.mockResolvedValue({
        ...TARGET_ROW("superadmin"),
        id: testId("s1"),
      });

      const result = await startImpersonationCommand(
        { userId: testId("s1"), reason: "TICKET-1" },
        CONFIRMATION,
      );

      expect(result).toEqual(SELF[locale]);
      expectNothingStarted();
    },
  );

  it.each(LOCALES)(
    "an unknown userId gives users.user-not-found in %s",
    async (locale) => {
      translationState.locale = locale;
      mockPrisma.user.findUnique.mockResolvedValue(null);

      const result = await startImpersonationCommand(
        { userId: testId("ghost"), reason: "TICKET-1" },
        CONFIRMATION,
      );

      expect(result).toEqual(NOT_FOUND[locale]);
      expectNothingStarted();
    },
  );

  it.each(LOCALES)(
    "auth.api.impersonateUser failing gives users.impersonation-start-failed in %s and forwards no cookies",
    async (locale) => {
      translationState.locale = locale;
      mockImpersonateUser.mockRejectedValue(new Error("auth down"));

      const result = await startImpersonationCommand(
        { userId: testId("u-target"), reason: "TICKET-1" },
        CONFIRMATION,
      );

      expect(result).toEqual(START_FAILED[locale]);
      expect(mockForwardAuthCookies).not.toHaveBeenCalled();
      expect(readImpersonationStart()).toBeUndefined();
    },
  );
});

describe("users.start-impersonation: service mode", () => {
  it.each(LOCALES)(
    "a superadmin in service mode without a confirmation gets the core text in %s and nothing is read or started",
    async (locale) => {
      translationState.locale = locale;

      const result = await startImpersonationCommand({
        userId: testId("u-target"),
        reason: "TICKET-1",
      });

      expect(result).toEqual(SERVICE_MODE_RESULTS[locale]);
      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
      expectNothingStarted();
    },
  );

  it("a confirmation for another organization is refused", async () => {
    const result = await startImpersonationCommand(
      { userId: testId("u-target"), reason: "TICKET-1" },
      { serviceModeConfirmed: true, organizationId: testId("org-2") },
    );

    expect(result).toEqual(SERVICE_MODE_RESULTS.pl);
    expectNothingStarted();
  });

  it("a confirmation that does not say it is confirmed is refused", async () => {
    const result = await startImpersonationCommand(
      { userId: testId("u-target"), reason: "TICKET-1" },
      { serviceModeConfirmed: false, organizationId: ORG_ID },
    );

    expect(result).toEqual(SERVICE_MODE_RESULTS.pl);
    expectNothingStarted();
  });
});

describe("users.start-impersonation: failure after the auth call", () => {
  it("auth.api.impersonateUser rejecting logs the failure with the actor and the target", async () => {
    const failureOfAuth = new Error("auth down");
    mockImpersonateUser.mockRejectedValue(failureOfAuth);

    await startImpersonationCommand(
      { userId: testId("u-target"), reason: "TICKET-1" },
      CONFIRMATION,
    );

    expect(logger.error).toHaveBeenCalledWith(
      "[USERS] Impersonation start failed",
      expect.objectContaining({
        err: failureOfAuth,
        actorUserId: testId("s1"),
        userId: testId("u-target"),
      }),
    );
  });

  it.each(LOCALES)(
    "forwardAuthCookies rejecting gives users.impersonation-start-failed in %s and logs it",
    async (locale) => {
      translationState.locale = locale;
      const failureOfCookies = new Error("cookies unavailable");
      mockForwardAuthCookies.mockRejectedValue(failureOfCookies);

      const result = await startImpersonationCommand(
        { userId: testId("u-target"), reason: "TICKET-1" },
        CONFIRMATION,
      );

      expect(result).toEqual(START_FAILED[locale]);
      expect(logger.error).toHaveBeenCalledWith(
        "[USERS] Impersonation start failed",
        expect.objectContaining({
          err: failureOfCookies,
          actorUserId: testId("s1"),
          userId: testId("u-target"),
        }),
      );
    },
  );

  it("a session user who is not a global admin is core.denied before the context or the target are read", async () => {
    mockEnv.ADMIN_IMPERSONATION = true;
    mockGetOrgContext.mockResolvedValue(ADMIN);
    mockGetSession.mockResolvedValue({
      user: { id: testId("a1"), role: "user" },
      session: {},
    });

    const result = await startImpersonationCommand({
      userId: testId("u-target"),
      reason: "TICKET-1",
    });

    expect(result).toEqual(DENIED.pl);
    expect(mockGetOrgContext).not.toHaveBeenCalled();
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    expectNothingStarted();
  });
});

describe("users.start-impersonation: revoking the created session", () => {
  it("a response without a session id and a failing forwardAuthCookies deletes nothing", async () => {
    mockImpersonateUser.mockResolvedValue({
      headers: START_RESPONSE_HEADERS,
      response: {},
    });
    mockForwardAuthCookies.mockRejectedValue(new Error("cookies unavailable"));

    const result = await startImpersonationCommand(
      { userId: testId("u-target"), reason: "TICKET-1" },
      CONFIRMATION,
    );

    expect(result).toEqual(START_FAILED.pl);
    expect(mockPrisma.session.deleteMany).not.toHaveBeenCalled();
  });

  it("a failing forwardAuthCookies deletes exactly the created session by id", async () => {
    mockImpersonateUser.mockResolvedValue({
      headers: START_RESPONSE_HEADERS,
      response: { session: { id: testId("s-1") } },
    });
    mockForwardAuthCookies.mockRejectedValue(new Error("cookies unavailable"));
    mockPrisma.session.deleteMany.mockResolvedValue({ count: 1 });

    const result = await startImpersonationCommand(
      { userId: testId("u-target"), reason: "TICKET-1" },
      CONFIRMATION,
    );

    expect(result).toEqual(START_FAILED.pl);
    expect(mockPrisma.session.deleteMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.session.deleteMany).toHaveBeenCalledWith({
      where: { id: testId("s-1") },
    });
  });

  it("a failing revoke is returned as a failure result, not thrown, and both failures are logged", async () => {
    const cookiesFailure = new Error("cookies unavailable");
    const revokeFailure = new Error("db down");
    mockImpersonateUser.mockResolvedValue({
      headers: START_RESPONSE_HEADERS,
      response: { session: { id: testId("s-1") } },
    });
    mockForwardAuthCookies.mockRejectedValue(cookiesFailure);
    mockPrisma.session.deleteMany.mockRejectedValue(revokeFailure);

    const result = await startImpersonationCommand(
      { userId: testId("u-target"), reason: "TICKET-1" },
      CONFIRMATION,
    );

    expect(result).toEqual(START_FAILED.pl);
    expect(mockPrisma.session.deleteMany).toHaveBeenCalledWith({
      where: { id: testId("s-1") },
    });
    expect(logger.error).toHaveBeenCalledWith(
      "[USERS] Impersonation start failed",
      {
        err: cookiesFailure,
        actorUserId: testId("s1"),
        userId: testId("u-target"),
      },
    );
    expect(logger.error).toHaveBeenCalledWith(
      "[USERS] Impersonation session revoke failed",
      {
        err: revokeFailure,
        actorUserId: testId("s1"),
        userId: testId("u-target"),
      },
    );
  });
});
