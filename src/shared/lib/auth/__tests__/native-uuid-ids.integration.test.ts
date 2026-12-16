import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { serializeSignedCookie } from "better-call";

const { envOverrides } = vi.hoisted(() => ({
  envOverrides: {} as Record<string, unknown>,
}));

vi.mock("@/server-registry.generated", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/server-registry.generated")>();
  const realEnv = actual.env;
  return {
    ...actual,
    env: new Proxy(
      {},
      {
        get: (_target, key) =>
          typeof key === "string" && key in envOverrides
            ? envOverrides[key]
            : Reflect.get(realEnv, key),
      },
    ),
  };
});
import { captureMail } from "@/shared/lib/mail/testing";

const mailCapture = captureMail();

afterAll(() => {
  mailCapture.restore();
});

import { auth } from "@/shared/lib/auth";
import { prisma } from "@/shared/lib/prisma";
import {
  createSession,
  createUser,
  resetDatabase,
} from "@/test/integration/database";

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function headersFor(sessionId: string): Promise<Headers> {
  const session = await prisma.session.findUniqueOrThrow({
    where: { id: sessionId },
    select: { token: true },
  });
  const cookie = await serializeSignedCookie(
    "better-auth.session_token",
    session.token,
    process.env.BETTER_AUTH_SECRET ?? "",
  );
  return new Headers({ cookie: cookie.split(";")[0] ?? "" });
}

beforeEach(async () => {
  for (const key of Object.keys(envOverrides)) {
    delete envOverrides[key];
  }
  await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("better-auth writes native uuid ids on a real database", () => {
  it("a public sign-up stores a UUIDv4 user id, and a duplicate sign-up answers with a UUIDv4 too", async () => {
    envOverrides.AUTH_PUBLIC_SIGNUP = true;
    envOverrides.MULTI_ORG = true;
    const body = {
      name: "Ida",
      email: "ida@a.example",
      password: "password-123456",
    };

    const first = await auth.api.signUpEmail({ body });
    const duplicate = await auth.api.signUpEmail({ body });

    expect(first.user.id).toMatch(UUID_V4);
    const stored = await prisma.user.findUniqueOrThrow({
      where: { email: "ida@a.example" },
      select: { id: true },
    });
    expect(stored.id).toBe(first.user.id);
    expect(duplicate.user.id).toMatch(UUID_V4);
    expect(duplicate.user.id).not.toBe(first.user.id);
    expect(await prisma.user.count()).toBe(1);
  });

  it("an organization, its owner member and an invitation created through better-auth get UUIDv4 ids", async () => {
    envOverrides.MULTI_ORG = true;
    const alice = await createUser({ email: "alice@a.example", role: "admin" });
    const session = await createSession({
      userId: alice.id,
      activeOrganizationId: null,
    });
    const headers = await headersFor(session.id);

    const organization = await auth.api.createOrganization({
      headers,
      body: { name: "Org U", slug: "org-u" },
    });
    const invitation = await auth.api.createInvitation({
      headers,
      body: {
        email: "nowy@a.example",
        role: "member",
        organizationId: organization?.id,
      },
    });

    const stored = await prisma.organization.findUniqueOrThrow({
      where: { slug: "org-u" },
      select: {
        id: true,
        members: { select: { id: true, userId: true, role: true } },
        invitations: { select: { id: true, email: true } },
      },
    });
    expect(stored.id).toMatch(UUID_V4);
    expect(organization?.id).toBe(stored.id);
    expect(stored.members).toHaveLength(1);
    expect(stored.members[0]?.id).toMatch(UUID_V4);
    expect(stored.members[0]?.userId).toBe(alice.id);
    expect(stored.members[0]?.role).toBe("owner");
    expect(stored.invitations).toEqual([
      { id: invitation.id, email: "nowy@a.example" },
    ]);
    expect(invitation.id).toMatch(UUID_V4);
  });

  it("reserveVerificationValue stores a UUIDv5-shaped deterministic id and refuses a second reservation", async () => {
    const context = await auth.$context;
    const reservation = {
      identifier: "uuid-ids-reserve",
      value: "x",
      expiresAt: new Date(Date.now() + 60_000),
    };

    const first =
      await context.internalAdapter.reserveVerificationValue(reservation);
    const second =
      await context.internalAdapter.reserveVerificationValue(reservation);

    expect(first).toBe(true);
    expect(second).toBe(false);
    const rows = await prisma.verification.findMany({ select: { id: true } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5/);
  });

  it("a lookup by a malformed id on a uuid column rejects instead of returning null", async () => {
    await expect(
      prisma.user.findUnique({ where: { id: "user-1" } }),
    ).rejects.toThrow();
  });
});
