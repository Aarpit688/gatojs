import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { serializeSignedCookie } from "better-call";

const { requestState, intlState } = vi.hoisted(() => ({
  requestState: { headers: new Headers() },
  intlState: {
    locale: "pl" as "pl" | "en",
    failTranslations: false,
    translationCalls: 0,
  },
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => requestState.headers),
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("next-intl/server", async () => {
  const { createIntlMock } =
    await import("@/shared/lib/commands/__tests__/intl-fixture");
  return createIntlMock(intlState);
});
import { captureMail } from "@/shared/lib/mail/testing";

const mailCapture = captureMail();

afterAll(() => {
  mailCapture.restore();
});

import { prisma } from "@/shared/lib/prisma";
import {
  createSession,
  createUser,
  readActiveOrganizationId,
  resetDatabase,
} from "@/test/integration/database";
import { testId } from "@/test/ids";
import { acceptInvitationCommand } from "../commands/accept-invitation-command";
import { enterOrganizationCommand } from "../commands/enter-organization-command";

const NO_ACCESS = {
  pl: {
    success: false,
    code: "organizations.no-access",
    error: "Brak dostępu do organizacji",
  },
  en: {
    success: false,
    code: "organizations.no-access",
    error: "You do not have access to this organization",
  },
};

const INVITATION_INVALID = {
  pl: {
    success: false,
    code: "organizations.invitation-invalid",
    error: "Nieprawidłowe zaproszenie",
  },
  en: {
    success: false,
    code: "organizations.invitation-invalid",
    error: "Invalid invitation",
  },
};

let world: {
  sessionId: string;
  orgA: string;
  orgB: string;
};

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

async function createOrganizationWithId(id: string, name: string) {
  await prisma.organization.create({
    data: {
      id,
      name,
      slug: name.toLowerCase().replaceAll(" ", "-"),
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    },
  });
}

beforeEach(async () => {
  await resetDatabase();
  intlState.locale = "pl";
  const user = await createUser({ email: "ala@a.example" });
  const outsider = await createUser({ email: "olek@b.example" });
  await createOrganizationWithId(testId("org-a"), "Org A");
  await createOrganizationWithId(testId("org-b"), "Org B");
  await prisma.member.create({
    data: { organizationId: testId("org-a"), userId: user.id, role: "member" },
  });
  await prisma.member.create({
    data: {
      organizationId: testId("org-b"),
      userId: outsider.id,
      role: "owner",
    },
  });
  const session = await createSession({
    userId: user.id,
    activeOrganizationId: null,
  });
  world = {
    sessionId: session.id,
    orgA: testId("org-a"),
    orgB: testId("org-b"),
  };
  requestState.headers = await headersFor(session.id);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("enterOrganizationCommand on a real database", () => {
  it('"org-a" gets the no-access code and leaves the session as it was', async () => {
    const result = await enterOrganizationCommand("org-a");

    expect(result).toEqual(NO_ACCESS.pl);
    expect(await readActiveOrganizationId(world.sessionId)).toBeNull();
  });

  it('"org-a" gets the English text in en', async () => {
    intlState.locale = "en";

    const result = await enterOrganizationCommand("org-a");

    expect(result).toEqual(NO_ACCESS.en);
  });

  it("the upper-case id of the user's organization enters it and stores the lower-case id", async () => {
    const result = await enterOrganizationCommand(
      "87590A0B-B019-8FE3-A98A-A0A463001A0D",
    );

    expect(result).toEqual({ success: true });
    expect(await readActiveOrganizationId(world.sessionId)).toBe(
      "87590a0b-b019-8fe3-a98a-a0a463001a0d",
    );
  });

  it("a well-formed id of an organization the user is not in gets no-access and the session stays", async () => {
    const result = await enterOrganizationCommand(world.orgB);

    expect(result).toEqual(NO_ACCESS.pl);
    expect(await readActiveOrganizationId(world.sessionId)).toBeNull();
  });

  it("a well-formed id of a missing organization gets no-access", async () => {
    const result = await enterOrganizationCommand(testId("org-missing"));

    expect(result).toEqual(NO_ACCESS.pl);
    expect(await readActiveOrganizationId(world.sessionId)).toBeNull();
  });
});

describe("acceptInvitationCommand on a real database", () => {
  it('"nie-istnieje" gets the invalid invitation code', async () => {
    const result = await acceptInvitationCommand({
      invitationId: "nie-istnieje",
    });

    expect(result).toEqual(INVITATION_INVALID.pl);
    expect(await prisma.member.count()).toBe(2);
  });

  it('"nie-istnieje" gets the English text in en', async () => {
    intlState.locale = "en";

    const result = await acceptInvitationCommand({
      invitationId: "nie-istnieje",
    });

    expect(result).toEqual(INVITATION_INVALID.en);
  });
});
