import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { test } from "@fast-check/vitest";
import {
  IMPERSONATION_ALLOWED_PATHS,
  IMPERSONATION_BLOCKED_PATHS,
  IMPERSONATION_BLOCKED_PREFIXES,
  assertNotImpersonating,
  isImpersonationBlockedPath,
} from "../impersonation-block";

const BLOCKED_MESSAGE =
  "Ta czynność jest niedostępna, gdy działasz jako inny użytkownik";

const IMPERSONATED = { session: { impersonatedBy: "u-super" } };
const OWN_SESSION = { session: { impersonatedBy: null } };

const EXACT_PATHS = [
  "/change-password",
  "/set-password",
  "/change-email",
  "/delete-user",
  "/delete-user/callback",
  "/link-social",
  "/unlink-account",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
  "/list-sessions",
  "/get-access-token",
  "/refresh-token",
  "/organization/delete",
  "/organization/leave",
  "/organization/update-member-role",
  "/organization/invite-member",
  "/organization/create-role",
  "/organization/update-role",
  "/organization/delete-role",
  "/verify-password",
  "/organization/accept-invitation",
  "/organization/create",
];

const OPEN_PATHS = [
  "/get-session",
  "/sign-out",
  "/organization/set-active",
  "/organization/list",
  "/organization/reject-invitation",
  "/organization/update",
  "/sign-in/email",
  "/update-session",
  "/organization/remove-member",
  "/two-factorial",
  "/passkeys",
  "/two-factor",
  "/passkey",
  "/admin",
  "/administrator/x",
  "/admin/stop-impersonating",
  "",
];

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return null;
}

function sessionLoader<T>(session: T): () => Promise<T> {
  return async () => session;
}

describe("the blocked surface", () => {
  it("lists exactly the twenty-three blocked exact paths", () => {
    expect([...IMPERSONATION_BLOCKED_PATHS].sort()).toEqual(
      [...EXACT_PATHS].sort(),
    );
  });

  it("lists exactly the three blocked prefixes", () => {
    expect([...IMPERSONATION_BLOCKED_PREFIXES].sort()).toEqual([
      "/admin/",
      "/passkey/",
      "/two-factor/",
    ]);
  });

  it("allows only /admin/stop-impersonating", () => {
    expect([...IMPERSONATION_ALLOWED_PATHS]).toEqual([
      "/admin/stop-impersonating",
    ]);
  });
});

describe("isImpersonationBlockedPath", () => {
  it.each(EXACT_PATHS)("blocks %s whatever the body", (path) => {
    expect(isImpersonationBlockedPath(path, {})).toBe(true);
    expect(isImpersonationBlockedPath(path, undefined)).toBe(true);
    expect(isImpersonationBlockedPath(path, null)).toBe(true);
  });

  it.each(["/two-factor/enable", "/two-factor/verify-totp", "/passkey/add"])(
    "blocks the plugin path %s",
    (path) => {
      expect(isImpersonationBlockedPath(path, {})).toBe(true);
    },
  );

  it.each([
    "/admin/list-users",
    "/admin/set-role",
    "/admin/impersonate-user",
    "/admin/get-user",
    "/admin/has-permission",
    "/admin/ban-user",
  ])("blocks the admin path %s", (path) => {
    expect(isImpersonationBlockedPath(path, {})).toBe(true);
  });

  it.each(OPEN_PATHS)("does not block %j", (path) => {
    expect(isImpersonationBlockedPath(path, {})).toBe(false);
  });

  it.each(["/change-password/", "/change-passwords", "/Change-Password"])(
    "does not block the near miss %s",
    (path) => {
      expect(isImpersonationBlockedPath(path, {})).toBe(false);
    },
  );

  test.prop([fc.string()])(
    "blocks any path under /admin/ except /admin/stop-impersonating",
    (suffix) => {
      expect(isImpersonationBlockedPath(`/admin/${suffix}`, {})).toBe(
        suffix !== "stop-impersonating",
      );
    },
  );

  test.prop([fc.string({ minLength: 1 })])(
    "blocks any path under /two-factor/ and /passkey/",
    (suffix) => {
      expect(isImpersonationBlockedPath(`/two-factor/${suffix}`, {})).toBe(
        true,
      );
      expect(isImpersonationBlockedPath(`/passkey/${suffix}`, {})).toBe(true);
    },
  );

  test.prop([fc.string({ minLength: 1 })])(
    "does not block a path that merely starts with the plugin name",
    (suffix) => {
      expect(
        isImpersonationBlockedPath(
          `/two-factor${suffix.replace("/", "x")}`,
          {},
        ),
      ).toBe(false);
      expect(
        isImpersonationBlockedPath(`/passkey${suffix.replace("/", "x")}`, {}),
      ).toBe(false);
    },
  );
});

describe("isImpersonationBlockedPath for /update-user", () => {
  it("allows a name change", () => {
    expect(
      isImpersonationBlockedPath("/update-user", { data: { name: "New" } }),
    ).toBe(false);
  });

  it("allows a flat name change", () => {
    expect(isImpersonationBlockedPath("/update-user", { name: "x" })).toBe(
      false,
    );
  });

  it("blocks a change that carries an email", () => {
    expect(
      isImpersonationBlockedPath("/update-user", {
        data: { email: "x@example.com" },
      }),
    ).toBe(true);
  });

  it("blocks a flat change that carries an email", () => {
    expect(
      isImpersonationBlockedPath("/update-user", { email: "x@example.com" }),
    ).toBe(true);
  });

  it("blocks a flat email next to a nested name", () => {
    expect(
      isImpersonationBlockedPath("/update-user", {
        email: "x@example.com",
        data: { name: "New" },
      }),
    ).toBe(true);
  });

  it("blocks a nested email next to a flat name", () => {
    expect(
      isImpersonationBlockedPath("/update-user", {
        name: "New",
        data: { email: "x@example.com" },
      }),
    ).toBe(true);
  });

  it("blocks a change that carries an email next to a name", () => {
    expect(
      isImpersonationBlockedPath("/update-user", {
        data: { name: "New", email: "x@example.com" },
      }),
    ).toBe(true);
  });

  it.each([
    undefined,
    null,
    {},
    { data: null },
    { data: {} },
    { data: "x" },
    { name: "x", image: "y" },
  ])("allows the body %j", (body) => {
    expect(isImpersonationBlockedPath("/update-user", body)).toBe(false);
  });

  it("does not apply the email rule to other paths", () => {
    expect(
      isImpersonationBlockedPath("/get-session", {
        data: { email: "x@example.com" },
      }),
    ).toBe(false);
    expect(
      isImpersonationBlockedPath("/get-session", { email: "x@example.com" }),
    ).toBe(false);
  });
});

describe("assertNotImpersonating", () => {
  it.each(EXACT_PATHS)(
    "refuses %s in an impersonated session with 403 IMPERSONATION_BLOCKED",
    async (path) => {
      const error = await rejection(
        assertNotImpersonating(path, {}, sessionLoader(IMPERSONATED)),
      );

      expect(error).toMatchObject({
        status: "FORBIDDEN",
        statusCode: 403,
        body: { code: "IMPERSONATION_BLOCKED", message: BLOCKED_MESSAGE },
      });
    },
  );

  it("refuses an admin path in an impersonated session", async () => {
    const error = await rejection(
      assertNotImpersonating(
        "/admin/list-users",
        {},
        sessionLoader(IMPERSONATED),
      ),
    );

    expect(error).toMatchObject({
      status: "FORBIDDEN",
      body: { code: "IMPERSONATION_BLOCKED" },
    });
  });

  it.each([{ data: { email: "x@example.com" } }, { email: "x@example.com" }])(
    "refuses /update-user with the email body %j",
    async (body) => {
      const error = await rejection(
        assertNotImpersonating(
          "/update-user",
          body,
          sessionLoader(IMPERSONATED),
        ),
      );

      expect(error).toMatchObject({
        status: "FORBIDDEN",
        body: { code: "IMPERSONATION_BLOCKED" },
      });
    },
  );

  it.each([{ data: { name: "New" } }, { name: "x" }])(
    "lets /update-user with the name body %j through",
    async (body) => {
      expect(
        await rejection(
          assertNotImpersonating(
            "/update-user",
            body,
            sessionLoader(IMPERSONATED),
          ),
        ),
      ).toBeNull();
    },
  );

  it.each(OPEN_PATHS)(
    "lets %j through in an impersonated session",
    async (path) => {
      expect(
        await rejection(
          assertNotImpersonating(path, {}, sessionLoader(IMPERSONATED)),
        ),
      ).toBeNull();
    },
  );

  it.each(EXACT_PATHS)(
    "lets %s through in a session that is not impersonated",
    async (path) => {
      expect(
        await rejection(
          assertNotImpersonating(path, {}, sessionLoader(OWN_SESSION)),
        ),
      ).toBeNull();
    },
  );

  it("treats a session without the impersonatedBy field as not impersonated", async () => {
    expect(
      await rejection(
        assertNotImpersonating(
          "/change-password",
          {},
          sessionLoader({ session: {} }),
        ),
      ),
    ).toBeNull();
  });

  it.each(["/change-password", "/admin/list-users", "/two-factor/enable"])(
    "does not throw for %s without any session",
    async (path) => {
      expect(
        await rejection(assertNotImpersonating(path, {}, sessionLoader(null))),
      ).toBeNull();
    },
  );

  it.each([...OPEN_PATHS, "/admin/stop-impersonating"])(
    "never loads the session for the unblocked path %j",
    async (path) => {
      const loadSession = vi.fn(async () => IMPERSONATED);

      await assertNotImpersonating(path, {}, loadSession);

      expect(loadSession).not.toHaveBeenCalled();
    },
  );

  it("never loads the session for /update-user with a name only", async () => {
    const loadSession = vi.fn(async () => IMPERSONATED);

    await assertNotImpersonating("/update-user", { name: "x" }, loadSession);

    expect(loadSession).not.toHaveBeenCalled();
  });

  it.each([
    ["/change-password", {}],
    ["/admin/list-users", {}],
    ["/two-factor/enable", {}],
    ["/verify-password", {}],
    ["/update-user", { email: "x@example.com" }],
    ["/update-user", { data: { email: "x@example.com" } }],
  ])(
    "loads the session exactly once for the blocked %s %j",
    async (path, body) => {
      const loadSession = vi.fn(async () => OWN_SESSION);

      await assertNotImpersonating(path, body, loadSession);

      expect(loadSession).toHaveBeenCalledTimes(1);
    },
  );

  it("propagates a failing session load for a blocked path", async () => {
    const error = await rejection(
      assertNotImpersonating("/change-password", {}, async () => {
        throw new Error("db down");
      }),
    );

    expect(error).toMatchObject({ message: "db down" });
  });
});
