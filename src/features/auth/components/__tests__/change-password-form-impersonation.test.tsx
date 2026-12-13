import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { TestIntlProvider } from "@/test/intl";
import coreMessagesEn from "@/app/messages/en.json";
import usersEn from "@/features/users/i18n/en.json";
import authEn from "../../i18n/en.json";

vi.mock("@/features/auth/services/commands/change-password-command", () => ({
  changePasswordCommand: vi.fn(),
}));
vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

import { ChangePasswordForm } from "../change-password-form";

const HINT = "Not available while you act as another user";
const messages = { ...coreMessagesEn, users: usersEn, auth: authEn };

function renderForm(impersonating: boolean) {
  return render(
    <TestIntlProvider locale="en" messages={messages}>
      <ChangePasswordForm impersonating={impersonating} />
    </TestIntlProvider>,
  );
}

describe("ChangePasswordForm while impersonating", () => {
  it("disables the submit control and shows the hint", () => {
    renderForm(true);

    expect(
      screen.getByRole("button", { name: "Change password" }),
    ).toBeDisabled();
    expect(screen.getByText(HINT)).toBeVisible();
  });

  it("disables the password fields", () => {
    renderForm(true);

    expect(screen.getByLabelText("Current password")).toBeDisabled();
    expect(screen.getByLabelText("New password")).toBeDisabled();
  });
});

describe("ChangePasswordForm while not impersonating", () => {
  it("keeps the submit control enabled and shows no hint", () => {
    renderForm(false);

    expect(
      screen.getByRole("button", { name: "Change password" }),
    ).toBeEnabled();
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });

  it("keeps the form usable when the prop is omitted", () => {
    render(
      <TestIntlProvider locale="en" messages={messages}>
        <ChangePasswordForm />
      </TestIntlProvider>,
    );

    expect(
      screen.getByRole("button", { name: "Change password" }),
    ).toBeEnabled();
  });
});
