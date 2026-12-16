import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { auditLogFiltersSchema } from "../audit-log.schemas";

const DEFAULTS = {
  page: 1,
  pageSize: 25,
  sortBy: "createdAt",
  sortDir: "desc",
};

describe("auditLogFiltersSchema userId", () => {
  it.each([
    "user-1",
    "u1",
    "clx0d9k2b0000abcd12345678",
    " 01a27925-0900-7000-8000-000000000000 ",
  ])("drops the malformed id %j", (userId) => {
    expect(auditLogFiltersSchema.parse({ userId })).toEqual(DEFAULTS);
  });

  it("lower-cases an upper-case id", () => {
    expect(
      auditLogFiltersSchema.parse({
        userId: "01A27925-0900-7000-8000-000000000000",
      }),
    ).toEqual({ ...DEFAULTS, userId: "01a27925-0900-7000-8000-000000000000" });
  });

  it("keeps a lower-case id", () => {
    expect(
      auditLogFiltersSchema.parse({
        userId: "87590a0b-b019-8fe3-a98a-a0a463001a0d",
      }),
    ).toEqual({ ...DEFAULTS, userId: "87590a0b-b019-8fe3-a98a-a0a463001a0d" });
  });

  it("a malformed id does not drop the other filters", () => {
    expect(
      auditLogFiltersSchema.parse({
        userId: "user-1",
        action: "member.invited",
      }),
    ).toEqual({ ...DEFAULTS, action: "member.invited" });
  });

  test.prop([fc.uuid()])(
    "any UUID in upper case becomes the lower-case userId filter",
    (userId) => {
      expect(
        auditLogFiltersSchema.parse({ userId: userId.toUpperCase() }).userId,
      ).toBe(userId);
    },
  );

  test.prop([
    fc
      .string({ maxLength: 60 })
      .filter(
        (value) =>
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            value,
          ),
      ),
  ])(
    "any string that is not a UUID leaves the userId filter unset",
    (userId) => {
      expect(auditLogFiltersSchema.parse({ userId })).not.toHaveProperty(
        "userId",
      );
    },
  );
});
