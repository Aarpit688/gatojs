import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetOrgContext, mockGetSwitchableOrganizations } = vi.hoisted(
  () => ({
    mockGetOrgContext: vi.fn(),
    mockGetSwitchableOrganizations: vi.fn(),
  }),
);

vi.mock("next-intl/server", () => ({
  setRequestLocale: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
}));
vi.mock("@/i18n/routing", () => ({
  redirect: vi.fn((args: unknown) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { args });
  }),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/env", () => ({ env: { MULTI_ORG: false } }));
vi.mock("@/gato.config", () => ({
  default: { app: { homePath: "/projects" } },
}));
vi.mock("@/shared/lib/auth/org-context", () => {
  class NoOrganizationError extends Error {}
  return { NoOrganizationError, getOrgContext: mockGetOrgContext };
});
vi.mock(
  "@/features/organizations/services/queries/switchable-organizations-query",
  () => ({ getSwitchableOrganizationsQuery: mockGetSwitchableOrganizations }),
);
vi.mock(
  "@/features/organizations/services/commands/enter-organization-command",
  () => ({ enterOrganizationCommand: vi.fn() }),
);
vi.mock("@/features/organizations/components/sign-out-button", () => ({
  SignOutButton: () => null,
}));
vi.mock("@/features/organizations/components/create-organization-form", () => ({
  CreateOrganizationForm: () => null,
}));

import { NoOrganizationError } from "@/shared/lib/auth/org-context";
import NoOrganizationPage from "../page";

const MEMBER_CONTEXT = {
  userId: "u1",
  organizationId: "org-a",
  orgRole: "member",
  userRole: "user",
  serviceMode: false,
};

describe("/no-organization page with app.homePath set to /projects", () => {
  beforeEach(() => {
    mockGetSwitchableOrganizations.mockResolvedValue([]);
  });

  it("redirects a user who has an organization to /projects in the en locale", async () => {
    mockGetOrgContext.mockResolvedValue(MEMBER_CONTEXT);

    await expect(
      NoOrganizationPage({ params: Promise.resolve({ locale: "en" }) }),
    ).rejects.toMatchObject({ args: { href: "/projects", locale: "en" } });
  });

  it("redirects a user who has an organization to /projects in the pl locale", async () => {
    mockGetOrgContext.mockResolvedValue(MEMBER_CONTEXT);

    await expect(
      NoOrganizationPage({ params: Promise.resolve({ locale: "pl" }) }),
    ).rejects.toMatchObject({ args: { href: "/projects", locale: "pl" } });
  });

  it("does not redirect a user without an organization", async () => {
    mockGetOrgContext.mockRejectedValue(new NoOrganizationError());

    await expect(
      NoOrganizationPage({ params: Promise.resolve({ locale: "en" }) }),
    ).resolves.toBeTruthy();
  });
});
