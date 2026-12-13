import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { TestIntlProvider } from "@/test/intl";
import coreEn from "@/app/messages/en.json";
import coreMessages from "@/app/messages/pl.json";
import usersEn from "../../i18n/en.json";
import usersPl from "../../i18n/pl.json";

vi.mock("@/shared/lib/auth/client", () => ({
  authClient: { admin: { stopImpersonating: vi.fn() } },
}));
vi.mock("@/i18n/routing", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

import { ImpersonationBanner } from "../impersonation-banner";

const EXPIRES_AT = "2026-12-12T12:30:00.000Z";

function renderBanner(options: {
  now: string;
  locale?: "pl" | "en";
  reason?: string | null;
  expiresAt?: string;
  active?: boolean;
}) {
  vi.setSystemTime(new Date(options.now));
  const locale = options.locale ?? "pl";
  const messages =
    locale === "pl"
      ? { ...coreMessages, users: usersPl }
      : { ...coreEn, users: usersEn };
  return render(
    <TestIntlProvider locale={locale} messages={messages}>
      <ImpersonationBanner
        active={options.active ?? true}
        userName="Jan Kowalski"
        reason={options.reason === undefined ? "TICKET-42" : options.reason}
        expiresAt={options.expiresAt ?? EXPIRES_AT}
      />
    </TestIntlProvider>,
  );
}

describe("ImpersonationBanner: reason and countdown", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        "Date",
        "setInterval",
        "clearInterval",
        "setTimeout",
        "clearTimeout",
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the reason and the minutes left in Polish", () => {
    renderBanner({ now: "2026-12-12T12:00:00.000Z" });

    expect(screen.getByText("Powód: TICKET-42")).toBeInTheDocument();
    expect(screen.getByText("Pozostało 30 min")).toBeInTheDocument();
  });

  it("shows the reason and the minutes left in English", () => {
    renderBanner({ now: "2026-12-12T12:00:00.000Z", locale: "en" });

    expect(screen.getByText("Reason: TICKET-42")).toBeInTheDocument();
    expect(screen.getByText("30 min left")).toBeInTheDocument();
  });

  it("shows no warning with 30 minutes left", () => {
    renderBanner({ now: "2026-12-12T12:00:00.000Z" });

    expect(
      screen.queryByText("Sesja wkrótce wygaśnie"),
    ).not.toBeInTheDocument();
  });

  it.each([
    ["2026-12-12T12:26:00.000Z", "Pozostało 4 min"],
    ["2026-12-12T12:27:00.000Z", "Pozostało 3 min"],
    ["2026-12-12T12:29:00.000Z", "Pozostało 1 min"],
  ])("with now %s warns that the session ends soon (%s)", (now, remaining) => {
    renderBanner({ now });

    expect(screen.getByText("Sesja wkrótce wygaśnie")).toBeInTheDocument();
    expect(screen.getByText(remaining)).toBeInTheDocument();
  });

  it("warns in English under 5 minutes", () => {
    renderBanner({ now: "2026-12-12T12:26:00.000Z", locale: "en" });

    expect(screen.getByText("This session ends soon")).toBeInTheDocument();
    expect(screen.getByText("4 min left")).toBeInTheDocument();
  });

  it.each([
    "2026-12-12T12:25:00.000Z",
    "2026-12-12T12:24:30.000Z",
    "2026-12-12T12:24:00.000Z",
    "2026-12-12T12:23:00.000Z",
  ])("shows no warning with 5 minutes or more left (now %s)", (now) => {
    renderBanner({ now });

    expect(
      screen.queryByText("Sesja wkrótce wygaśnie"),
    ).not.toBeInTheDocument();
  });

  it("with exactly 5 minutes left shows 5 min and no warning", () => {
    renderBanner({ now: "2026-12-12T12:25:00.000Z" });

    expect(screen.getByText("Pozostało 5 min")).toBeInTheDocument();
    expect(
      screen.queryByText("Sesja wkrótce wygaśnie"),
    ).not.toBeInTheDocument();
  });

  it("an expired session shows 0 min left and the warning", () => {
    renderBanner({ now: "2026-12-12T12:40:00.000Z" });

    expect(screen.getByText("Pozostało 0 min")).toBeInTheDocument();
    expect(screen.getByText("Sesja wkrótce wygaśnie")).toBeInTheDocument();
  });

  it("the countdown moves on its own: a minute later it shows 29 min", () => {
    renderBanner({ now: "2026-12-12T12:00:00.000Z" });

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.getByText("Pozostało 29 min")).toBeInTheDocument();
    expect(screen.queryByText("Pozostało 30 min")).not.toBeInTheDocument();
  });

  it("the warning appears by itself once the last 5 minutes start", () => {
    renderBanner({ now: "2026-12-12T12:00:00.000Z" });
    expect(
      screen.queryByText("Sesja wkrótce wygaśnie"),
    ).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(26 * 60_000);
    });

    expect(screen.getByText("Sesja wkrótce wygaśnie")).toBeInTheDocument();
    expect(screen.getByText("Pozostało 4 min")).toBeInTheDocument();
  });

  it("shows no reason line when the session has no reason", () => {
    renderBanner({ now: "2026-12-12T12:00:00.000Z", reason: null });

    expect(screen.queryByText(/Powód/)).not.toBeInTheDocument();
    expect(screen.getByText("Pozostało 30 min")).toBeInTheDocument();
  });

  it("renders the reason as plain text, not as markup", () => {
    renderBanner({
      now: "2026-12-12T12:00:00.000Z",
      reason: "<b>pilne</b>",
    });

    expect(screen.getByText("Powód: <b>pilne</b>")).toBeInTheDocument();
    expect(document.querySelector("b")).toBeNull();
  });

  it("has exactly one button, the one that stops impersonation, and no way to extend", () => {
    renderBanner({ now: "2026-12-12T12:26:00.000Z" });

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName("Wróć do własnego konta");
    expect(screen.queryByText(/przedłuż|extend/i)).not.toBeInTheDocument();
  });

  it("still shows the target name", () => {
    renderBanner({ now: "2026-12-12T12:00:00.000Z" });

    expect(
      screen.getByText(/Zalogowano jako Jan Kowalski/),
    ).toBeInTheDocument();
  });

  it("renders nothing and no countdown when inactive", () => {
    const { container } = renderBanner({
      now: "2026-12-12T12:00:00.000Z",
      active: false,
    });

    expect(container).toBeEmptyDOMElement();
  });
});

describe("ImpersonationBanner: invalid expiry", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["", "not-a-date"])(
    "with expiresAt %j shows no countdown and no NaN, and keeps the stop button",
    (expiresAt) => {
      const { container } = renderBanner({
        now: "2026-12-12T12:00:00.000Z",
        expiresAt,
      });

      expect(container).not.toHaveTextContent("NaN");
      expect(screen.queryByText(/Pozostało/)).not.toBeInTheDocument();
      expect(screen.getByRole("button")).toHaveAccessibleName(
        "Wróć do własnego konta",
      );
    },
  );
});
