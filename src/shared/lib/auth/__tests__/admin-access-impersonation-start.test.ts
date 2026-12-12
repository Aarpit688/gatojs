import { APIError } from "better-auth/api";
import { describe, expect, it } from "vitest";
import {
  ADMIN_TARGET_PATHS,
  CLOSED_ADMIN_PATHS,
  assertAdminActionAllowed,
} from "../admin-access";
import type { UserRole } from "../roles";

const PANEL_ONLY_MESSAGE = "Ta akcja jest dostępna tylko w panelu użytkowników";
const NO_IMPERSONATION_MESSAGE =
  "Brak uprawnień do podszycia się pod tego użytkownika";
const IMPERSONATE_PATH = "/admin/impersonate-user";

type Input = Parameters<typeof assertAdminActionAllowed>[0];

function inputFor(overrides: Partial<Input>): Input {
  return {
    path: IMPERSONATE_PATH,
    actorRole: "superadmin",
    targetRole: "user",
    requestedRole: null,
    adminImpersonation: false,
    impersonationStartOpen: false,
    sessionImpersonatedBy: null,
    ...overrides,
  };
}

function caughtError(input: Input): unknown {
  try {
    assertAdminActionAllowed(input);
  } catch (error) {
    return error;
  }
  return null;
}

describe("assertAdminActionAllowed: /admin/impersonate-user without an open start scope", () => {
  it.each([
    ["superadmin", "user", false],
    ["superadmin", "admin", false],
    ["superadmin", "admin", true],
    ["admin", "user", true],
    ["admin", "user", false],
    ["admin", "admin", true],
    ["user", "user", true],
    ["superadmin", "superadmin", false],
    ["superadmin", null, false],
  ] as const)(
    "actor %s on target %s (ADMIN_IMPERSONATION=%s) gets 403 with the panel-only message",
    (actorRole, targetRole, adminImpersonation) => {
      const error = caughtError(
        inputFor({ actorRole, targetRole, adminImpersonation }),
      );

      expect(error).toBeInstanceOf(APIError);
      expect(error).toMatchObject({
        status: "FORBIDDEN",
        statusCode: 403,
        body: { message: PANEL_ONLY_MESSAGE },
      });
    },
  );
});

describe("assertAdminActionAllowed: /admin/impersonate-user inside an open start scope", () => {
  it.each([
    ["superadmin", "user", false],
    ["superadmin", "admin", false],
    ["superadmin", "admin", true],
    ["admin", "user", true],
  ] as const)(
    "actor %s on target %s (ADMIN_IMPERSONATION=%s) passes",
    (actorRole, targetRole, adminImpersonation) => {
      expect(
        caughtError(
          inputFor({
            actorRole,
            targetRole,
            adminImpersonation,
            impersonationStartOpen: true,
          }),
        ),
      ).toBeNull();
    },
  );

  it.each([
    ["admin", "user", false],
    ["admin", "admin", true],
    ["user", "user", true],
  ] as const)(
    "actor %s on target %s (ADMIN_IMPERSONATION=%s) still gets the impersonation rule message",
    (actorRole, targetRole, adminImpersonation) => {
      const error = caughtError(
        inputFor({
          actorRole,
          targetRole,
          adminImpersonation,
          impersonationStartOpen: true,
        }),
      );

      expect(error).toMatchObject({
        status: "FORBIDDEN",
        statusCode: 403,
        body: {
          message: NO_IMPERSONATION_MESSAGE,
        },
      });
    },
  );

  it.each(["admin", "user", "superadmin"] as const)(
    "actor %s on a missing target still gets the impersonation rule message",
    (actorRole) => {
      expect(
        caughtError(
          inputFor({
            actorRole,
            targetRole: null,
            adminImpersonation: true,
            impersonationStartOpen: true,
          }),
        ),
      ).toMatchObject({ body: { message: NO_IMPERSONATION_MESSAGE } });
    },
  );
});

describe("assertAdminActionAllowed: the start scope opens nothing else", () => {
  it.each([
    ["superadmin", "superadmin"],
    ["admin", "superadmin"],
  ] as const)(
    "actor %s on a superadmin target is refused even with the scope open",
    (actorRole, targetRole) => {
      expect(
        caughtError(
          inputFor({
            actorRole,
            targetRole,
            adminImpersonation: true,
            impersonationStartOpen: true,
          }),
        ),
      ).toMatchObject({ status: "FORBIDDEN", statusCode: 403 });
    },
  );

  it.each(CLOSED_ADMIN_PATHS)(
    "%s stays closed for a superadmin even with the start scope open",
    (path) => {
      expect(
        caughtError(
          inputFor({
            path,
            actorRole: "superadmin",
            targetRole: "user",
            impersonationStartOpen: true,
          }),
        ),
      ).toMatchObject({
        statusCode: 403,
        body: { message: PANEL_ONLY_MESSAGE },
      });
    },
  );

  it.each([
    "/admin/update-user",
    "/admin/list-user-sessions",
    "/admin/revoke-user-session",
  ])("%s is allowed for a superadmin regardless of the scope", (path) => {
    for (const impersonationStartOpen of [true, false]) {
      expect(
        caughtError(inputFor({ path, impersonationStartOpen })),
      ).toBeNull();
    }
  });

  it.each(["/admin/stop-impersonating", "/admin/list-users"])(
    "%s is allowed for every actor regardless of the scope",
    (path) => {
      const actors: UserRole[] = ["user", "admin", "superadmin"];
      for (const actorRole of actors) {
        for (const impersonationStartOpen of [true, false]) {
          expect(
            caughtError(
              inputFor({
                path,
                actorRole,
                targetRole: null,
                impersonationStartOpen,
              }),
            ),
          ).toBeNull();
        }
      }
    },
  );

  it("CLOSED_ADMIN_PATHS and ADMIN_TARGET_PATHS are unchanged and the endpoint is not a closed path", () => {
    expect([...CLOSED_ADMIN_PATHS].sort()).toEqual([
      "/admin/ban-user",
      "/admin/remove-user",
      "/admin/revoke-user-sessions",
      "/admin/set-role",
      "/admin/set-user-password",
      "/admin/unban-user",
    ]);
    expect(ADMIN_TARGET_PATHS).toContain(IMPERSONATE_PATH);
    expect(CLOSED_ADMIN_PATHS).not.toContain(IMPERSONATE_PATH);
  });
});

describe("assertAdminActionAllowed: a start from an impersonation session", () => {
  it.each([
    ["superadmin", "user", false],
    ["superadmin", "admin", false],
    ["admin", "user", true],
  ] as const)(
    "actor %s on target %s (ADMIN_IMPERSONATION=%s) is refused with the scope open when the session is already impersonated",
    (actorRole, targetRole, adminImpersonation) => {
      const error = caughtError(
        inputFor({
          actorRole,
          targetRole,
          adminImpersonation,
          impersonationStartOpen: true,
          sessionImpersonatedBy: "u-super",
        }),
      );

      expect(error).toBeInstanceOf(APIError);
      expect(error).toMatchObject({
        status: "FORBIDDEN",
        statusCode: 403,
        body: { message: NO_IMPERSONATION_MESSAGE },
      });
    },
  );

  it("the same call passes when the session is not impersonated", () => {
    expect(
      caughtError(
        inputFor({ impersonationStartOpen: true, sessionImpersonatedBy: null }),
      ),
    ).toBeNull();
  });

  it.each([
    "/admin/stop-impersonating",
    "/admin/list-users",
    "/admin/update-user",
  ])("%s is not affected by an impersonated session", (path) => {
    expect(
      caughtError(
        inputFor({
          path,
          actorRole: "superadmin",
          targetRole: "user",
          impersonationStartOpen: true,
          sessionImpersonatedBy: "u-super",
        }),
      ),
    ).toBeNull();
  });
});
