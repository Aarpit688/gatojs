import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { testId } from "@/test/ids";
import { assertWellFormedIds } from "../malformed-id-guard";

const INVALID_INPUT = {
  status: "BAD_REQUEST",
  statusCode: 400,
  body: { code: "core.invalid-input", message: "Invalid data" },
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function thrownBy(run: () => void): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return null;
}

describe("assertWellFormedIds on /organization/*", () => {
  it.each([
    ["/organization/set-active", "organizationId", "org-a"],
    ["/organization/get-full-organization", "organizationId", "1"],
    ["/organization/update-member-role", "memberId", "m1"],
    ["/organization/accept-invitation", "invitationId", "nie-istnieje"],
    ["/organization/reject-invitation", "invitationId", "x"],
    ["/organization/cancel-invitation", "invitationId", "inv-1"],
    ["/organization/remove-member", "memberIdOrEmail", "m1"],
    ["/organization/remove-member", "organizationId", "org-a"],
  ])("%s rejects %s %j", (path, field, value) => {
    expect(
      thrownBy(() => assertWellFormedIds(path, { [field]: value }, undefined)),
    ).toMatchObject(INVALID_INPUT);
  });

  it("rejects a malformed query id", () => {
    expect(
      thrownBy(() =>
        assertWellFormedIds("/organization/get-invitation", undefined, {
          id: "inv-1",
        }),
      ),
    ).toMatchObject(INVALID_INPUT);
  });

  it("rejects a non-string organization id", () => {
    expect(
      thrownBy(() =>
        assertWellFormedIds(
          "/organization/set-active",
          { organizationId: 42 },
          undefined,
        ),
      ),
    ).toMatchObject(INVALID_INPUT);
  });

  it("lets an email through as memberIdOrEmail", () => {
    expect(
      thrownBy(() =>
        assertWellFormedIds(
          "/organization/remove-member",
          { memberIdOrEmail: "ala@example.com" },
          undefined,
        ),
      ),
    ).toBeNull();
  });

  it("lets a well-formed member id through as memberIdOrEmail", () => {
    expect(
      thrownBy(() =>
        assertWellFormedIds(
          "/organization/remove-member",
          {
            memberIdOrEmail: testId("member"),
            organizationId: testId("org-a"),
          },
          undefined,
        ),
      ),
    ).toBeNull();
  });

  it("lets a null organization id through on set-active", () => {
    expect(
      thrownBy(() =>
        assertWellFormedIds(
          "/organization/set-active",
          { organizationId: null },
          undefined,
        ),
      ),
    ).toBeNull();
  });

  it("lets a body and a query without any id fields through", () => {
    expect(
      thrownBy(() =>
        assertWellFormedIds(
          "/organization/create",
          { name: "Acme", slug: "acme" },
          {},
        ),
      ),
    ).toBeNull();
    expect(
      thrownBy(() =>
        assertWellFormedIds("/organization/list", undefined, undefined),
      ),
    ).toBeNull();
  });

  it("lets well-formed ids in every checked field through, upper case included", () => {
    expect(
      thrownBy(() =>
        assertWellFormedIds(
          "/organization/update-member-role",
          {
            organizationId: "87590A0B-B019-8FE3-A98A-A0A463001A0D",
            memberId: testId("member"),
            invitationId: testId("invitation"),
          },
          { id: testId("invitation") },
        ),
      ),
    ).toBeNull();
  });
});

describe("assertWellFormedIds on /admin/*", () => {
  it.each([
    "/admin/ban-user",
    "/admin/unban-user",
    "/admin/set-role",
    "/admin/remove-user",
    "/admin/impersonate-user",
    "/admin/revoke-user-sessions",
  ])('%s rejects userId "user-1"', (path) => {
    expect(
      thrownBy(() =>
        assertWellFormedIds(path, { userId: "user-1" }, undefined),
      ),
    ).toMatchObject(INVALID_INPUT);
  });

  it("rejects a userId given as an array", () => {
    expect(
      thrownBy(() =>
        assertWellFormedIds(
          "/admin/ban-user",
          { userId: [testId("target")] },
          undefined,
        ),
      ),
    ).toMatchObject(INVALID_INPUT);
  });

  it("lets a well-formed userId through", () => {
    expect(
      thrownBy(() =>
        assertWellFormedIds(
          "/admin/ban-user",
          { userId: testId("target") },
          undefined,
        ),
      ),
    ).toBeNull();
  });

  it("lets a body without userId through", () => {
    expect(
      thrownBy(() =>
        assertWellFormedIds("/admin/stop-impersonating", {}, undefined),
      ),
    ).toBeNull();
  });
});

describe("assertWellFormedIds outside the checked prefixes", () => {
  it.each([
    ["/sign-up/email", { name: "Jan", invitationId: "x" }],
    ["/update-user", { name: "Jan", userId: "user-1" }],
    ["/get-session", undefined],
  ])("%s is not checked", (path, body) => {
    expect(
      thrownBy(() => assertWellFormedIds(path, body, undefined)),
    ).toBeNull();
  });
});

describe("assertWellFormedIds properties", () => {
  test.prop([
    fc.string({ maxLength: 60 }).filter((value) => !UUID_PATTERN.test(value)),
  ])("any non-UUID string as an admin userId is rejected", (userId) => {
    expect(
      thrownBy(() =>
        assertWellFormedIds("/admin/ban-user", { userId }, undefined),
      ),
    ).toMatchObject(INVALID_INPUT);
  });

  test.prop([fc.uuid()])(
    "any UUID as an organization id passes",
    (organizationId) => {
      expect(
        thrownBy(() =>
          assertWellFormedIds(
            "/organization/set-active",
            { organizationId: organizationId.toUpperCase() },
            undefined,
          ),
        ),
      ).toBeNull();
    },
  );

  test.prop([
    fc
      .string({ maxLength: 40 })
      .filter((value) => !value.includes("@") && !UUID_PATTERN.test(value)),
  ])(
    "any memberIdOrEmail without @ that is not a UUID is rejected",
    (value) => {
      expect(
        thrownBy(() =>
          assertWellFormedIds(
            "/organization/remove-member",
            { memberIdOrEmail: value },
            undefined,
          ),
        ),
      ).toMatchObject(INVALID_INPUT);
    },
  );
});

describe("assertWellFormedIds with no body or query", () => {
  it.each([
    ["/organization/set-active", null, null],
    ["/admin/ban-user", null, undefined],
  ])("%s with body %j and query %j passes", (path, body, query) => {
    expect(thrownBy(() => assertWellFormedIds(path, body, query))).toBeNull();
  });
});

describe("assertWellFormedIds on query ids", () => {
  it.each([
    ["/organization/list-members", { organizationId: "x" }],
    ["/organization/list-invitations", { organizationId: "org-a" }],
    ["/organization/get-full-organization", { organizationId: "1" }],
    [
      "/organization/get-active-member-role",
      { organizationId: testId("org-a"), userId: "y" },
    ],
    [
      "/organization/get-active-member-role",
      { organizationId: "x", userId: testId("user") },
    ],
    ["/admin/get-user", { id: "x" }],
    ["/admin/get-user", { id: "user-1" }],
  ])("%s rejects the query %j", (path, query) => {
    expect(
      thrownBy(() => assertWellFormedIds(path, undefined, query)),
    ).toMatchObject(INVALID_INPUT);
  });

  it.each([
    ["/organization/list-members", { organizationId: testId("org-a") }],
    [
      "/organization/get-active-member-role",
      {
        organizationId: "87590A0B-B019-8FE3-A98A-A0A463001A0D",
        userId: testId("user"),
      },
    ],
    ["/admin/get-user", { id: testId("user") }],
    ["/admin/list-users", { searchValue: "ala", limit: "10" }],
  ])("%s lets the query %j through", (path, query) => {
    expect(
      thrownBy(() => assertWellFormedIds(path, undefined, query)),
    ).toBeNull();
  });
});
