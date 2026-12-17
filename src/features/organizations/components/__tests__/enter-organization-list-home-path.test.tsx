import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { mockEnter, mockToastError, navigations } = vi.hoisted(() => ({
  mockEnter: vi.fn(),
  mockToastError: vi.fn(),
  navigations: [] as string[],
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/i18n/routing", () => ({
  useRouter: () => ({
    push: (href: string) => navigations.push(href),
    refresh: vi.fn(),
  }),
}));
vi.mock("sonner", () => ({
  toast: { error: mockToastError, success: vi.fn() },
}));
vi.mock("@/gato.config", () => ({
  default: { app: { homePath: "/projects" } },
}));
vi.mock(
  "@/features/organizations/services/commands/enter-organization-command",
  () => ({ enterOrganizationCommand: mockEnter }),
);

import { EnterOrganizationList } from "../enter-organization-list";

const ORGANIZATIONS = [{ id: "org-a", name: "Alfa", isMember: false }];

describe("EnterOrganizationList with app.homePath set to /projects", () => {
  beforeEach(() => {
    navigations.length = 0;
  });

  it("navigates to /projects after entering an organization", async () => {
    mockEnter.mockResolvedValue({ success: true, data: undefined });
    const user = userEvent.setup();
    render(<EnterOrganizationList organizations={ORGANIZATIONS} />);

    await user.click(screen.getByRole("button", { name: "Alfa" }));

    await waitFor(() => expect(navigations).toEqual(["/projects"]));
  });

  it("does not navigate when entering the organization fails", async () => {
    mockEnter.mockResolvedValue({
      success: false,
      error: "Organization not found",
    });
    const user = userEvent.setup();
    render(<EnterOrganizationList organizations={ORGANIZATIONS} />);

    await user.click(screen.getByRole("button", { name: "Alfa" }));

    await waitFor(() =>
      expect(mockToastError).toHaveBeenCalledWith("Organization not found"),
    );
    expect(navigations).toEqual([]);
  });
});
