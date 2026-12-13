import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const { mockRequireModuleAccess, mockRequireUser, changePasswordProps } =
  vi.hoisted(() => ({
    mockRequireModuleAccess: vi.fn(),
    mockRequireUser: vi.fn(),
    changePasswordProps: vi.fn(),
  }));

vi.mock("next-intl/server", () => ({
  setRequestLocale: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
}));
vi.mock("@/env", () => ({ env: { MULTI_ORG: false } }));
vi.mock("@/shared/lib/auth/require-module-access", () => ({
  requireModuleAccess: mockRequireModuleAccess,
}));
vi.mock("@/shared/lib/auth/helpers", () => ({
  requireUser: mockRequireUser,
}));
vi.mock("@/shared/components/page-header", () => ({
  PageHeader: () => null,
}));
vi.mock("@/shared/components/slot", () => ({ Slot: () => null }));
vi.mock("@/features/account/components/account-details", () => ({
  AccountDetails: () => null,
}));
vi.mock("@/features/auth/components/change-password-form", () => ({
  ChangePasswordForm: (props: unknown) => {
    changePasswordProps(props);
    return null;
  },
}));

import AccountPage from "../page";

function contextWith(impersonatedBy: string | null) {
  return {
    userId: "user-1",
    organizationId: "org-1",
    orgRole: "member",
    userRole: "user",
    serviceMode: false,
    impersonatedBy,
  };
}

async function renderPage() {
  render(await AccountPage({ params: Promise.resolve({ locale: "en" }) }));
}

describe("/account impersonation wiring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({
      id: "user-1",
      name: "Ann",
      email: "ann@example.com",
    });
  });

  it("passes impersonating=true to the change-password form when the session is impersonated", async () => {
    mockRequireModuleAccess.mockResolvedValue(contextWith("u-super"));

    await renderPage();

    expect(changePasswordProps).toHaveBeenCalledWith({ impersonating: true });
  });

  it("passes impersonating=false to the change-password form for a normal session", async () => {
    mockRequireModuleAccess.mockResolvedValue(contextWith(null));

    await renderPage();

    expect(changePasswordProps).toHaveBeenCalledWith({ impersonating: false });
  });
});
