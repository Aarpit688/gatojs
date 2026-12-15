import { createElement } from "react";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { z } from "zod";

vi.hoisted(() => {
  process.env.SMTP_URL = "smtp://127.0.0.1:1025";
  delete process.env.MAIL_PROVIDER;
  delete process.env.RESEND_API_KEY;
});

import { defineEmail, sendEmail } from "@/shared/lib/mail";
import { EmailLayout } from "@/shared/lib/mail/layout";
import { loadOrganizationName } from "@/shared/lib/mail/organization-branding";
import { captureMail } from "@/shared/lib/mail/testing";
import { prisma } from "@/shared/lib/prisma";
import { runInOrganizationScope } from "@/shared/lib/tenant-scope/organization-scope";
import {
  createOrganization,
  createUser,
  resetDatabase,
} from "@/test/integration/database";
import { testId } from "@/test/ids";

const branded = defineEmail({
  id: "test.branded",
  props: z.object({}),
  subject: () => "Branded",
  render: ({ locale }) =>
    createElement(
      EmailLayout,
      { preview: "Branded", locale },
      createElement("p", null, "Body text"),
    ),
});

let orgA: { id: string };
let orgB: { id: string };
let capture: ReturnType<typeof captureMail> | null = null;

beforeEach(async () => {
  await resetDatabase();
  const alice = await createUser({ email: "alice@a.example" });
  const bob = await createUser({ email: "bob@b.example" });
  orgB = await createOrganization({
    name: "Globex",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    members: [{ userId: bob.id, role: "owner" }],
  });
  orgA = await createOrganization({
    name: "Acme",
    createdAt: new Date("2026-02-01T00:00:00.000Z"),
    members: [{ userId: alice.id, role: "owner" }],
  });
});

afterEach(() => {
  capture?.restore();
  capture = null;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("loadOrganizationName on a real database", () => {
  it("returns each organization's own name even when the other is older", async () => {
    expect(await loadOrganizationName(orgA.id)).toBe("Acme");
    expect(await loadOrganizationName(orgB.id)).toBe("Globex");
  });

  it("returns null for an unknown id", async () => {
    expect(await loadOrganizationName(testId("nope"))).toBeNull();
  });

  it("is not refused by the tenant guard inside an organization scope", async () => {
    const name = await runInOrganizationScope(orgA.id, () =>
      loadOrganizationName(orgA.id),
    );

    expect(name).toBe("Acme");
  });
});

describe("sendEmail organization isolation on a real database", () => {
  it("renders only the requested organization's name", async () => {
    capture = captureMail();

    const result = await sendEmail({
      template: branded,
      to: "ann@example.com",
      props: {},
      locale: "en",
      delivery: "direct",
      organizationId: orgA.id,
    });

    expect(result.ok).toBe(true);
    expect(capture.sent[0]?.html).toContain("Acme");
    expect(capture.sent[0]?.html).not.toContain("Globex");
  });
});
