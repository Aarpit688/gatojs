import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { currentSession } = vi.hoisted(() => ({
  currentSession: {
    value: null as null | {
      user: { id: string; role: string };
      session: {
        id: string;
        activeOrganizationId: string | null;
        impersonatedBy: string | null;
      };
    },
  },
}));

vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("next-intl/server", () => ({ getLocale: vi.fn(async () => "en") }));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
vi.mock("@/i18n/routing", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));
vi.mock("@/shared/lib/auth", () => ({
  auth: { api: { getSession: vi.fn(async () => currentSession.value) } },
}));

import { prisma } from "@/shared/lib/prisma";
import { getOrgContext } from "@/shared/lib/auth/org-context";
import { auditActor } from "@/shared/lib/audit";
import {
  createOrganization,
  createSession,
  createUser,
  resetDatabase,
} from "@/test/integration/database";
import { writeAuditLog } from "../services/write-audit-log";
import { listAuditLogsQuery } from "../services/queries/audit-log-queries";

let world: {
  admin: { id: string };
  alice: { id: string };
  bob: { id: string };
  orgA: { id: string };
  orgB: { id: string };
};

async function signInAs(
  user: { id: string },
  organization: { id: string },
  impersonatedBy: string | null = null,
) {
  const session = await createSession({
    userId: user.id,
    activeOrganizationId: organization.id,
  });
  currentSession.value = {
    user: { id: user.id, role: "user" },
    session: {
      id: session.id,
      activeOrganizationId: organization.id,
      impersonatedBy,
    },
  };
}

beforeEach(async () => {
  await resetDatabase();
  currentSession.value = null;
  const admin = await createUser({
    email: "support@team.example",
    role: "superadmin",
  });
  const alice = await createUser({ email: "alice@a.example" });
  const bob = await createUser({ email: "bob@b.example" });
  const orgA = await createOrganization({
    name: "Org A",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    members: [{ userId: alice.id, role: "owner" }],
  });
  const orgB = await createOrganization({
    name: "Org B",
    createdAt: new Date("2026-02-01T00:00:00.000Z"),
    members: [{ userId: bob.id, role: "owner" }],
  });
  world = { admin, alice, bob, orgA, orgB };
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("audit rows written during impersonation, on a real database", () => {
  it("persists impersonatedBy in the acting organization and organization B sees no row", async () => {
    await writeAuditLog({
      organizationId: world.orgA.id,
      actorUserId: world.alice.id,
      action: "member.invited",
      entityType: "invitation",
      entityId: "inv-1",
      impersonatedBy: world.admin.id,
    });

    await signInAs(world.bob, world.orgB);
    const seenByB = await listAuditLogsQuery({});
    await signInAs(world.alice, world.orgA);
    const seenByA = await listAuditLogsQuery({});

    expect(seenByB.items).toEqual([]);
    expect(seenByB.totalItems).toBe(0);
    expect(seenByA.items).toHaveLength(1);
    expect(seenByA.items[0]).toMatchObject({
      action: "member.invited",
      entityId: "inv-1",
    });
    const stored = await prisma.auditLog.findMany({
      where: { organizationId: world.orgA.id },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      userId: world.alice.id,
      impersonatedBy: world.admin.id,
    });
    expect(
      await prisma.auditLog.count({ where: { organizationId: world.orgB.id } }),
    ).toBe(0);
  });

  it("a row written without impersonation stores impersonatedBy null", async () => {
    await writeAuditLog({
      organizationId: world.orgA.id,
      actorUserId: world.alice.id,
      action: "member.invited",
      entityType: "invitation",
    });

    const row = await prisma.auditLog.findFirstOrThrow({
      where: { organizationId: world.orgA.id },
    });
    expect(row.impersonatedBy).toBeNull();
  });

  it("rows of both organizations keep their own attribution", async () => {
    await writeAuditLog({
      organizationId: world.orgA.id,
      actorUserId: world.alice.id,
      action: "a.action",
      entityType: "x",
      impersonatedBy: world.admin.id,
    });
    await writeAuditLog({
      organizationId: world.orgB.id,
      actorUserId: world.bob.id,
      action: "b.action",
      entityType: "x",
    });

    const rowA = await prisma.auditLog.findFirstOrThrow({
      where: { organizationId: world.orgA.id },
    });
    const rowB = await prisma.auditLog.findFirstOrThrow({
      where: { organizationId: world.orgB.id },
    });
    expect(rowA.impersonatedBy).toBe(world.admin.id);
    expect(rowB.impersonatedBy).toBeNull();
  });

  it("a context built from an impersonation session files a row naming the target as user and the actor as impersonatedBy", async () => {
    await signInAs(world.alice, world.orgA, world.admin.id);

    const context = await getOrgContext();
    await writeAuditLog({
      ...auditActor(context),
      action: "member.invited",
      entityType: "invitation",
    });

    const row = await prisma.auditLog.findFirstOrThrow({
      where: { organizationId: world.orgA.id },
    });
    expect(row).toMatchObject({
      userId: world.alice.id,
      impersonatedBy: world.admin.id,
      serviceMode: false,
    });
  });

  it("the audit row survives deleting the impersonating actor's account with the id kept as plain text", async () => {
    await writeAuditLog({
      organizationId: world.orgA.id,
      actorUserId: world.alice.id,
      action: "member.invited",
      entityType: "invitation",
      impersonatedBy: world.admin.id,
    });

    await prisma.user.delete({ where: { id: world.admin.id } });

    const row = await prisma.auditLog.findFirstOrThrow({
      where: { organizationId: world.orgA.id },
    });
    expect(row.impersonatedBy).toBe(world.admin.id);
  });
});
