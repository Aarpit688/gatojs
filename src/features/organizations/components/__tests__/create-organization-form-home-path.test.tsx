import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TestIntlProvider } from "@/test/intl";
import coreEn from "@/app/messages/en.json";
import organizationsEn from "../../i18n/en.json";

const { mockCreate, mockToastError, navigations } = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockToastError: vi.fn(),
  navigations: [] as string[],
}));

vi.mock("@/shared/lib/auth/client", () => ({
  authClient: { organization: { create: mockCreate } },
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

import { CreateOrganizationForm } from "../create-organization-form";

async function createAcme() {
  const user = userEvent.setup();
  render(
    <TestIntlProvider
      locale="en"
      messages={{ ...coreEn, organizations: organizationsEn }}
    >
      <CreateOrganizationForm />
    </TestIntlProvider>,
  );
  await user.type(screen.getByLabelText("Organization name"), "Acme");
  await user.click(screen.getByRole("button", { name: "Create" }));
}

describe("CreateOrganizationForm with app.homePath set to /projects", () => {
  beforeEach(() => {
    navigations.length = 0;
  });

  it("navigates to /projects after creating the organization", async () => {
    mockCreate.mockResolvedValue({
      data: { id: "org-1", slug: "acme" },
      error: null,
    });

    await createAcme();

    await waitFor(() => expect(navigations).toEqual(["/projects"]));
  });

  it("does not navigate when creating the organization fails", async () => {
    mockCreate.mockResolvedValue({
      data: null,
      error: { code: "UNKNOWN", message: "boom" },
    });

    await createAcme();

    await waitFor(() => expect(mockToastError).toHaveBeenCalledTimes(1));
    expect(navigations).toEqual([]);
  });
});
