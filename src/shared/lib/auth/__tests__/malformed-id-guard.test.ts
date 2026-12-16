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

  it("lets well-formed lower-case ids in every checked field through", () => {
    expect(
      thrownBy(() =>
        assertWellFormedIds(
          "/organization/update-member-role",
          {
            organizationId: "87590a0b-b019-8fe3-a98a-a0a463001a0d",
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
    "any lower-case UUID as an organization id passes",
    (organizationId) => {
      expect(
        thrownBy(() =>
          assertWellFormedIds(
            "/organization/set-active",
            { organizationId },
            undefined,
          ),
        ),
      ).toBeNull();
    },
  );

  test.prop([fc.uuid().filter((value) => /[a-f]/.test(value))])(
    "any UUID with upper-case letters as an organization id is rejected, because better-auth compares ids as strings",
    (organizationId) => {
      expect(
        thrownBy(() =>
          assertWellFormedIds(
            "/organization/set-active",
            { organizationId: organizationId.toUpperCase() },
            undefined,
          ),
        ),
      ).toMatchObject(INVALID_INPUT);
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
        organizationId: "87590a0b-b019-8fe3-a98a-a0a463001a0d",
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

const UPPER = "87590A0B-B019-8FE3-A98A-A0A463001A0D";
const LOWER = "87590a0b-b019-8fe3-a98a-a0a463001a0d";

describe("assertWellFormedIds rejects upper-case ids, because better-auth compares ids as strings and upper case skipped organization events, audit and self-action checks", () => {
  it.each([
    ["/organization/update-member-role", { memberId: UPPER }, undefined],
    ["/organization/delete", { organizationId: UPPER }, undefined],
    ["/organization/remove-member", { memberIdOrEmail: UPPER }, undefined],
    ["/organization/accept-invitation", { invitationId: UPPER }, undefined],
    ["/organization/get-invitation", undefined, { id: UPPER }],
    ["/organization/list-members", undefined, { organizationId: UPPER }],
    [
      "/organization/get-active-member-role",
      undefined,
      { organizationId: LOWER, userId: UPPER },
    ],
    ["/admin/ban-user", { userId: UPPER }, undefined],
    ["/admin/get-user", undefined, { id: UPPER }],
    [
      "/admin/ban-user",
      { userId: "87590a0b-b019-8fe3-a98a-a0a463001a0D" },
      undefined,
    ],
  ])("%s rejects body %j, query %j", (path, body, query) => {
    expect(
      thrownBy(() => assertWellFormedIds(path, body, query)),
    ).toMatchObject(INVALID_INPUT);
  });

  it.each([
    ["/organization/update-member-role", { memberId: LOWER }, undefined],
    ["/organization/delete", { organizationId: LOWER }, undefined],
    ["/admin/ban-user", { userId: LOWER }, undefined],
    ["/admin/get-user", undefined, { id: LOWER }],
  ])(
    "%s lets the lower-case body %j, query %j through",
    (path, body, query) => {
      expect(thrownBy(() => assertWellFormedIds(path, body, query))).toBeNull();
    },
  );
});

describe("assertWellFormedIds on list filters by id", () => {
  it.each([
    ["/admin/list-users", { filterField: "id", filterValue: "x" }],
    ["/admin/list-users", { filterField: "id", filterValue: UPPER }],
    ["/admin/list-users", { filterField: "userId", filterValue: "user-1" }],
    ["/organization/list-members", { filterField: "id", filterValue: "x" }],
    [
      "/organization/list-members",
      { filterField: "userId", filterValue: UPPER },
    ],
    [
      "/organization/list-members",
      { filterField: "organizationId", filterValue: "org-a" },
    ],
  ])("%s rejects the query %j", (path, query) => {
    expect(
      thrownBy(() => assertWellFormedIds(path, undefined, query)),
    ).toMatchObject(INVALID_INPUT);
  });

  it.each([
    ["/admin/list-users", { filterField: "id", filterValue: LOWER }],
    [
      "/organization/list-members",
      { filterField: "userId", filterValue: LOWER },
    ],
    ["/admin/list-users", { filterField: "email", filterValue: "x" }],
    ["/admin/list-users", { filterField: "email", filterValue: UPPER }],
    [
      "/organization/list-members",
      { filterField: "email", filterValue: "ala" },
    ],
    ["/admin/list-users", { filterField: "role", filterValue: "admin" }],
  ])("%s lets the query %j through", (path, query) => {
    expect(
      thrownBy(() => assertWellFormedIds(path, undefined, query)),
    ).toBeNull();
  });
});
