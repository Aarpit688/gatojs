import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockCreate } = vi.hoisted(() => ({ mockCreate: vi.fn() }));

vi.mock("@/shared/lib/prisma", () => ({
  prisma: { auditLog: { create: mockCreate } },
}));

import { writeAuditLog } from "../write-audit-log";

const BASE_EVENT = {
  organizationId: "org-a",
  actorUserId: "u-target",
  action: "member.invited",
  entityType: "invitation",
};

function createdData(): Record<string, unknown> {
  expect(mockCreate).toHaveBeenCalledTimes(1);
  return mockCreate.mock.calls[0][0].data;
}

beforeEach(() => {
  mockCreate.mockReset();
  mockCreate.mockResolvedValue(undefined);
});

describe("writeAuditLog: impersonatedBy", () => {
  it("stores the impersonating actor next to the acting user", async () => {
    await writeAuditLog({ ...BASE_EVENT, impersonatedBy: "u-admin" });

    expect(createdData()).toMatchObject({
      organizationId: "org-a",
      userId: "u-target",
      impersonatedBy: "u-admin",
    });
  });

  it("an event without the field stores null, not undefined", async () => {
    await writeAuditLog(BASE_EVENT);

    expect(createdData()).toHaveProperty("impersonatedBy", null);
  });

  it("an event with impersonatedBy null stores null", async () => {
    await writeAuditLog({ ...BASE_EVENT, impersonatedBy: null });

    expect(createdData()).toHaveProperty("impersonatedBy", null);
  });

  it("an event with impersonatedBy undefined stores null", async () => {
    await writeAuditLog({ ...BASE_EVENT, impersonatedBy: undefined });

    expect(createdData()).toHaveProperty("impersonatedBy", null);
  });

  it("keeps the other columns unchanged when impersonatedBy is set", async () => {
    await writeAuditLog({
      ...BASE_EVENT,
      entityId: "inv-1",
      serviceMode: false,
      impersonatedBy: "u-admin",
    });

    expect(createdData()).toMatchObject({
      organizationId: "org-a",
      userId: "u-target",
      action: "member.invited",
      entityType: "invitation",
      entityId: "inv-1",
      channel: "WEB",
      credentialId: null,
      serviceMode: false,
      impersonatedBy: "u-admin",
    });
  });
});
