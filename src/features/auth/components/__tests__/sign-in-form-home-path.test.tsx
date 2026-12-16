import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderAuthForm } from "./helpers/render";
import { AUTH_ERROR, AUTH_SUCCESS } from "./helpers/mocks";

const { mockSignIn, mockToastError, navigations } = vi.hoisted(() => ({
  mockSignIn: vi.fn(),
  mockToastError: vi.fn(),
  navigations: [] as string[],
}));

vi.mock("@/shared/lib/auth/client", () => ({
  authClient: { signIn: { email: mockSignIn } },
}));
vi.mock("@/gato.config", () => ({
  default: { app: { homePath: "/projects" } },
}));
vi.mock("@/i18n/routing", () => ({
  useRouter: () => ({ push: (href: string) => navigations.push(href) }),
  Link: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("sonner", () => ({
  toast: { error: mockToastError, success: vi.fn() },
}));

import { SignInForm } from "../sign-in-form";

async function signInWith(next: string | undefined) {
  const user = userEvent.setup();
  renderAuthForm(<SignInForm next={next} />);
  await user.type(screen.getByLabelText("Email"), "invitee@example.com");
  await user.type(screen.getByLabelText("Hasło"), "password123");
  await user.click(screen.getByRole("button", { name: "Zaloguj się" }));
}

describe("SignInForm with app.homePath set to /projects", () => {
  beforeEach(() => {
    navigations.length = 0;
    mockSignIn.mockResolvedValue(AUTH_SUCCESS);
  });

  it("goes to /projects after signing in without next", async () => {
    await signInWith(undefined);

    await waitFor(() => expect(navigations).toEqual(["/projects"]));
  });

  it("goes to /projects when next is a protocol-relative url", async () => {
    await signInWith("//evil.com");

    await waitFor(() => expect(navigations).toEqual(["/projects"]));
  });

  it("goes to a valid local next path instead of /projects", async () => {
    await signInWith("/users");

    await waitFor(() => expect(navigations).toEqual(["/users"]));
  });

  it("does not navigate after a failed sign-in", async () => {
    mockSignIn.mockResolvedValue(AUTH_ERROR);

    await signInWith(undefined);

    await waitFor(() =>
      expect(mockToastError).toHaveBeenCalledWith("Nie udało się zalogować"),
    );
    expect(navigations).toEqual([]);
  });
});
