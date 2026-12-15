import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TestIntlProvider } from "@/test/intl";
import corePl from "@/app/messages/pl.json";
import coreEn from "@/app/messages/en.json";
import organizationsPl from "../../i18n/pl.json";
import organizationsEn from "../../i18n/en.json";

const { mockCreate, mockPush, mockRefresh, mockToastError } = vi.hoisted(
  () => ({
    mockCreate: vi.fn(),
    mockPush: vi.fn(),
    mockRefresh: vi.fn(),
    mockToastError: vi.fn(),
  }),
);

vi.mock("@/shared/lib/auth/client", () => ({
  authClient: { organization: { create: mockCreate } },
}));

vi.mock("@/i18n/routing", () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

vi.mock("sonner", () => ({
  toast: { error: mockToastError, success: vi.fn() },
}));

import { CreateOrganizationForm } from "../create-organization-form";

const PL = {
  locale: "pl",
  messages: { ...corePl, organizations: organizationsPl },
  nameLabel: "Nazwa organizacji",
  submit: "Utwórz",
};
const EN = {
  locale: "en",
  messages: { ...coreEn, organizations: organizationsEn },
  nameLabel: "Organization name",
  submit: "Create",
};

async function submitWithError(locale: typeof PL, error: unknown) {
  mockCreate.mockResolvedValue({ data: null, error });
  const user = userEvent.setup();
  render(
    <TestIntlProvider locale={locale.locale} messages={locale.messages}>
      <CreateOrganizationForm />
    </TestIntlProvider>,
  );
  await user.type(screen.getByLabelText(locale.nameLabel), "Acme");
  await user.click(screen.getByRole("button", { name: locale.submit }));
  await waitFor(() => expect(mockToastError).toHaveBeenCalledTimes(1));
}

describe("CreateOrganizationForm server error codes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("translates ORGANIZATION_SLUG_ALREADY_TAKEN in en", async () => {
    await submitWithError(EN, {
      code: "ORGANIZATION_SLUG_ALREADY_TAKEN",
      message: "Organization slug already taken",
    });

    expect(mockToastError).toHaveBeenCalledWith(
      "An organization with this name already exists",
    );
  });

  it("translates ORGANIZATION_SLUG_ALREADY_TAKEN in pl", async () => {
    await submitWithError(PL, {
      code: "ORGANIZATION_SLUG_ALREADY_TAKEN",
      message: "Organization slug already taken",
    });

    expect(mockToastError).toHaveBeenCalledWith(
      "Organizacja o tej nazwie już istnieje",
    );
  });

  it("translates ORGANIZATION_ADMIN_REQUIRED in pl", async () => {
    await submitWithError(PL, {
      code: "ORGANIZATION_ADMIN_REQUIRED",
      message: "Managing the organization requires the admin role",
    });

    expect(mockToastError).toHaveBeenCalledWith(
      "Zarządzanie organizacją wymaga roli administratora",
    );
  });

  it("shows the generic error for an unknown code and never the raw text", async () => {
    await submitWithError(EN, {
      code: "SOMETHING_NEW",
      message: "Raw server text",
    });

    expect(mockToastError).toHaveBeenCalledWith(
      "Something went wrong. Please try again.",
    );
    expect(JSON.stringify(mockToastError.mock.calls)).not.toContain(
      "Raw server text",
    );
  });

  it("shows the generic error for an error without a code and never the raw text", async () => {
    await submitWithError(EN, { message: "Raw server text" });

    expect(mockToastError).toHaveBeenCalledWith(
      "Something went wrong. Please try again.",
    );
    expect(JSON.stringify(mockToastError.mock.calls)).not.toContain(
      "Raw server text",
    );
  });
});
