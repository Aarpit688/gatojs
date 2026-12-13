import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { currentSession, mockTrackAudit } = vi.hoisted(() => ({
  mockTrackAudit: vi.fn(),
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

vi.mock("@/shared/lib/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/lib/audit")>()),
  trackAudit: (event: unknown) => mockTrackAudit(event),
}));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next-intl/server", async () => {
  const { createApiKeysIntlMock } =
    await import("../commands/__tests__/api-keys-intl-fixture");
  return createApiKeysIntlMock({
    locale: "en",
    failTranslations: false,
    translationCalls: 0,
  });
});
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
import { withoutTenantScope } from "@/shared/lib/tenant-scope";
import {
  createApiKeyCommand,
  deleteApiKeyCommand,
  revokeApiKeyCommand,
} from "../commands/api-key-commands";
import {
  createOrganization,
  createSession,
  createUser,
  resetDatabase,
} from "@/test/integration/database";

const BLOCKED = {
  success: false,
  code: "core.impersonation-blocked",
  error:
    "This action is not available while you act as another user. Return to your own account first.",
};

const VALID_INPUT = {
  name: "New key",
  scopes: ["organization:read"],
  expiresInDays: null,
};

let world: {
  alice: { id: string };
  bob: { id: string };
  superadmin: { id: string };
  orgA: { id: string };
  orgB: { id: string };
};
let counter = 0;

async function signInAs(
  user: { id: string },
  organization: { id: string },
  impersonatedBy: string | null,
): Promise<void> {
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

async function seedKey(organizationId: string): Promise<{ id: string }> {
  counter += 1;
  return prisma.apiKey.create({
    data: {
      organizationId,
      name: `key-${counter}`,
      displayPrefix: `pfx_${counter}`,
      hashedKey: `hash-${counter}`,
      scopes: ["organization:read"],
    },
    select: { id: true },
  });
}

async function keyCounts() {
  return withoutTenantScope("test: count keys of both organizations", () =>
    Promise.all([
      prisma.apiKey.count({ where: { organizationId: world.orgA.id } }),
      prisma.apiKey.count({ where: { organizationId: world.orgB.id } }),
    ]),
  );
}

beforeEach(async () => {
  await resetDatabase();
  currentSession.value = null;
  counter = 0;
  mockTrackAudit.mockReset();
  mockTrackAudit.mockResolvedValue(undefined);
  const alice = await createUser({ email: "alice@a.example" });
  const bob = await createUser({ email: "bob@b.example" });
  const superadmin = await createUser({
    email: "serwis@webamigos.example",
    role: "superadmin",
  });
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
  world = { alice, bob, superadmin, orgA, orgB };
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("api key commands while impersonating", () => {
  it("api-keys.create is blocked and writes no ApiKey row", async () => {
    await signInAs(world.alice, world.orgA, world.superadmin.id);

    const result = await createApiKeyCommand(VALID_INPUT);

    expect(result).toEqual(BLOCKED);
    expect(await keyCounts()).toEqual([0, 0]);
    expect(mockTrackAudit).not.toHaveBeenCalled();
  });

  it("api-keys.revoke is blocked and leaves the key active", async () => {
    const key = await seedKey(world.orgA.id);
    await signInAs(world.alice, world.orgA, world.superadmin.id);

    const result = await revokeApiKeyCommand({ id: key.id });

    expect(result).toEqual(BLOCKED);
    const row = await prisma.apiKey.findUniqueOrThrow({
      where: { id: key.id, organizationId: world.orgA.id },
      select: { revokedAt: true },
    });
    expect(row.revokedAt).toBeNull();
    expect(mockTrackAudit).not.toHaveBeenCalled();
  });

  it("api-keys.delete is blocked and keeps the key", async () => {
    const key = await seedKey(world.orgA.id);
    await signInAs(world.alice, world.orgA, world.superadmin.id);

    const result = await deleteApiKeyCommand({ id: key.id });

    expect(result).toEqual(BLOCKED);
    expect(await keyCounts()).toEqual([1, 0]);
    expect(mockTrackAudit).not.toHaveBeenCalled();
  });

  it("the block precedes input validation", async () => {
    await signInAs(world.alice, world.orgA, world.superadmin.id);

    const result = await createApiKeyCommand({ name: "" });

    expect(result).toEqual(BLOCKED);
  });
});

describe("api key commands in a normal session", () => {
  it("api-keys.create writes one key in the caller's organization only", async () => {
    await signInAs(world.alice, world.orgA, null);

    const result = await createApiKeyCommand(VALID_INPUT);

    expect(result.success).toBe(true);
    expect(await keyCounts()).toEqual([1, 0]);
  });

  it("api-keys.revoke revokes the caller's own key", async () => {
    const key = await seedKey(world.orgA.id);
    await signInAs(world.alice, world.orgA, null);

    const result = await revokeApiKeyCommand({ id: key.id });

    expect(result).toEqual({ success: true });
    const row = await prisma.apiKey.findUniqueOrThrow({
      where: { id: key.id, organizationId: world.orgA.id },
      select: { revokedAt: true },
    });
    expect(row.revokedAt).not.toBeNull();
  });

  it("api-keys.delete cannot touch another organization's key", async () => {
    const foreign = await seedKey(world.orgB.id);
    await signInAs(world.alice, world.orgA, null);

    const result = await deleteApiKeyCommand({ id: foreign.id });

    expect(result).toMatchObject({
      success: false,
      code: "api-keys.key-not-found",
    });
    expect(await keyCounts()).toEqual([0, 1]);
  });
});
