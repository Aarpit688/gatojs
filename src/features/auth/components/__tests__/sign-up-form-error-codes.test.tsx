import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TestIntlProvider } from "@/test/intl";
import corePl from "@/app/messages/pl.json";
import coreEn from "@/app/messages/en.json";
import authPl from "../../i18n/pl.json";
import authEn from "../../i18n/en.json";

const { mockSignUp, mockPush, mockToastError } = vi.hoisted(() => ({
  mockSignUp: vi.fn(),
  mockPush: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock("@/shared/lib/auth/client", () => ({
  authClient: { signUp: { email: mockSignUp } },
}));

vi.mock("@/i18n/routing", () => ({
  useRouter: () => ({ push: mockPush }),
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("sonner", () => ({
  toast: { error: mockToastError, success: vi.fn() },
}));

import { SignUpForm } from "../sign-up-form";

const PL = {
  locale: "pl",
  messages: { ...corePl, auth: authPl },
  name: "Imię i nazwisko",
  password: "Hasło",
  submit: "Zarejestruj się",
};
const EN = {
  locale: "en",
  messages: { ...coreEn, auth: authEn },
  name: "Full name",
  password: "Password",
  submit: "Sign up",
};

async function submitWithError(locale: typeof PL, error: unknown) {
  mockSignUp.mockResolvedValue({ data: null, error });
  const user = userEvent.setup();
  render(
    <TestIntlProvider locale={locale.locale} messages={locale.messages}>
      <SignUpForm />
    </TestIntlProvider>,
  );
  await user.type(screen.getByLabelText(locale.name), "Jan Kowalski");
  await user.type(screen.getByLabelText("Email"), "test@example.com");
  await user.type(screen.getByLabelText(locale.password), "password123");
  await user.click(screen.getByRole("button", { name: locale.submit }));
  await waitFor(() => expect(mockToastError).toHaveBeenCalledTimes(1));
}

describe("SignUpForm server error codes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the English text of SIGNUP_DISABLED in en", async () => {
    await submitWithError(EN, {
      code: "SIGNUP_DISABLED",
      message: "Sign-up is disabled",
    });

    expect(mockToastError).toHaveBeenCalledWith("Sign-up is disabled");
  });

  it("shows the Polish text of SIGNUP_DISABLED in pl", async () => {
    await submitWithError(PL, {
      code: "SIGNUP_DISABLED",
      message: "Sign-up is disabled",
    });

    expect(mockToastError).toHaveBeenCalledWith("Rejestracja jest wyłączona");
  });

  it("translates USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL in pl", async () => {
    await submitWithError(PL, {
      code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
      message: "User already exists. Use another email.",
    });

    expect(mockToastError).toHaveBeenCalledWith(
      "Konto z tym adresem e-mail już istnieje",
    );
  });

  it("shows the generic sign-up error for an unknown code and never the raw text", async () => {
    await submitWithError(PL, {
      code: "SOMETHING_NEW",
      message: "Raw server text",
    });

    expect(mockToastError).toHaveBeenCalledWith("Nie udało się utworzyć konta");
    expect(JSON.stringify(mockToastError.mock.calls)).not.toContain(
      "Raw server text",
    );
  });

  it("shows the generic sign-up error for an error without a code and never the raw text", async () => {
    await submitWithError(PL, { message: "Raw server text" });

    expect(mockToastError).toHaveBeenCalledWith("Nie udało się utworzyć konta");
    expect(JSON.stringify(mockToastError.mock.calls)).not.toContain(
      "Raw server text",
    );
  });

  it("shows the generic sign-up error in en for an unknown code", async () => {
    await submitWithError(EN, {
      code: "SOMETHING_NEW",
      message: "Raw server text",
    });

    expect(mockToastError).toHaveBeenCalledWith("Could not create the account");
  });
});
