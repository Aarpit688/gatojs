import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TestIntlProvider } from "@/test/intl";
import coreEn from "@/app/messages/en.json";
import corePl from "@/app/messages/pl.json";

vi.mock("@/i18n/routing", () => ({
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

import AccountMenuLink from "../account-menu-link";

describe("AccountMenuLink", () => {
  it("links to /account with the label Account in en", () => {
    render(
      <TestIntlProvider locale="en" messages={coreEn}>
        <AccountMenuLink closeMenu={() => undefined} />
      </TestIntlProvider>,
    );

    expect(screen.getByRole("link", { name: "Account" })).toHaveAttribute(
      "href",
      "/account",
    );
  });

  it("links to /account with the label Konto in pl", () => {
    render(
      <TestIntlProvider locale="pl" messages={corePl}>
        <AccountMenuLink closeMenu={() => undefined} />
      </TestIntlProvider>,
    );

    expect(screen.getByRole("link", { name: "Konto" })).toHaveAttribute(
      "href",
      "/account",
    );
  });

  it("calls closeMenu once when clicked", async () => {
    const user = userEvent.setup();
    const closeMenu = vi.fn();
    render(
      <TestIntlProvider locale="en" messages={coreEn}>
        <AccountMenuLink closeMenu={closeMenu} />
      </TestIntlProvider>,
    );

    await user.click(screen.getByRole("link", { name: "Account" }));

    expect(closeMenu).toHaveBeenCalledTimes(1);
  });
});
