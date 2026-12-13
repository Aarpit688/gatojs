import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TestIntlProvider } from "@/test/intl";
import { usersMessages } from "./messages";

const { mockStopImpersonating, mockPush, mockRefresh, mockToastError } =
  vi.hoisted(() => ({
    mockStopImpersonating: vi.fn(),
    mockPush: vi.fn(),
    mockRefresh: vi.fn(),
    mockToastError: vi.fn(),
  }));

vi.mock("@/shared/lib/auth/client", () => ({
  authClient: { admin: { stopImpersonating: mockStopImpersonating } },
}));
vi.mock("@/i18n/routing", () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));
vi.mock("sonner", () => ({ toast: { error: mockToastError } }));

import { ImpersonationBanner } from "../impersonation-banner";

function renderBanner(active: boolean) {
  return render(
    <TestIntlProvider locale="pl" messages={usersMessages}>
      <ImpersonationBanner
        active={active}
        userName="Jan Kowalski"
        reason="TICKET-42"
        expiresAt="2099-01-01T00:00:00.000Z"
      />
    </TestIntlProvider>,
  );
}

const STOP_BUTTON = { name: "Wróć do własnego konta" };

describe("ImpersonationBanner", () => {
  beforeEach(() => {
    mockStopImpersonating.mockResolvedValue({ error: null });
  });

  it("nic nie renderuje, gdy nieaktywny", () => {
    const { container } = renderBanner(false);
    expect(container).toBeEmptyDOMElement();
  });

  it("pokazuje nazwę impersonowanego użytkownika", () => {
    renderBanner(true);
    expect(
      screen.getByText(/Zalogowano jako Jan Kowalski/),
    ).toBeInTheDocument();
  });

  it("kończy impersonację przez locale-aware router", async () => {
    const user = userEvent.setup();
    renderBanner(true);

    await user.click(screen.getByRole("button", STOP_BUTTON));

    expect(mockStopImpersonating).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/users");
    expect(mockRefresh).toHaveBeenCalled();
  });

  it("błąd zakończenia → toast i brak nawigacji", async () => {
    mockStopImpersonating.mockResolvedValue({ error: { message: "boom" } });
    const user = userEvent.setup();
    renderBanner(true);

    await user.click(screen.getByRole("button", STOP_BUTTON));

    expect(mockToastError).toHaveBeenCalledWith(
      "Nie udało się zakończyć impersonacji",
    );
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("nieoczekiwany wyjątek → toast i odblokowany przycisk", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockStopImpersonating.mockRejectedValue(new Error("network down"));
    const user = userEvent.setup();
    renderBanner(true);

    const button = screen.getByRole("button", STOP_BUTTON);
    await user.click(button);

    await waitFor(() =>
      expect(mockToastError).toHaveBeenCalledWith(
        "Nie udało się zakończyć impersonacji",
      ),
    );
    expect(button).not.toBeDisabled();
    consoleError.mockRestore();
  });

  it("kończy impersonację samym authClient.admin.stopImpersonating, bez żadnej komendy serwerowej", async () => {
    const user = userEvent.setup();
    renderBanner(true);

    await user.click(screen.getByRole("button", STOP_BUTTON));

    expect(mockStopImpersonating).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/users");
  });
});
