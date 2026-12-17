import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { mockCommand, navigations } = vi.hoisted(() => ({
  mockCommand: vi.fn(),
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
vi.mock("@/gato.config", () => ({
  default: { app: { homePath: "/projects" } },
}));
vi.mock(
  "@/features/organizations/services/commands/accept-invitation-command",
  () => ({ acceptInvitationCommand: mockCommand }),
);

import { AcceptInvitationButton } from "../accept-invitation-button";

describe("AcceptInvitationButton with app.homePath set to /projects", () => {
  beforeEach(() => {
    navigations.length = 0;
  });

  it("navigates to /projects after accepting the invitation", async () => {
    mockCommand.mockResolvedValue({
      success: true,
      data: { organizationId: "org-1" },
    });
    const user = userEvent.setup();
    render(<AcceptInvitationButton invitationId="inv-1" />);

    await user.click(screen.getByRole("button"));

    await waitFor(() => expect(navigations).toEqual(["/projects"]));
  });

  it("does not navigate when accepting the invitation fails", async () => {
    mockCommand.mockResolvedValue({
      success: false,
      code: "organizations.accept-failed",
      error: "Could not accept the invitation",
    });
    const user = userEvent.setup();
    render(<AcceptInvitationButton invitationId="inv-1" />);

    await user.click(screen.getByRole("button"));

    await screen.findByRole("alert");
    expect(navigations).toEqual([]);
  });
});
