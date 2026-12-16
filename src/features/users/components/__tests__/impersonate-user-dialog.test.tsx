import { testId } from "@/test/ids";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TestIntlProvider } from "@/test/intl";
import { ServiceModeProvider } from "@/shared/components/service-mode/service-mode-provider";
import {
  LOCALES,
  suspensionMessages,
  type SuspensionLocale,
} from "./suspension-messages";

const { mockPush, mockRefresh, mockStart, toastMock } = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockRefresh: vi.fn(),
  mockStart: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

vi.mock("@/i18n/routing", () => ({
  useRouter: () => ({ refresh: mockRefresh, push: mockPush }),
}));
vi.mock("../../services/commands/start-impersonation-command", () => ({
  startImpersonationCommand: mockStart,
}));
vi.mock("sonner", () => ({ toast: toastMock }));

import { ImpersonateUserDialog } from "../impersonate-user-dialog";

const COPY = {
  en: {
    title: "Sign in as Jan Kowalski",
    reason: "Reason (for example a ticket number)",
    submit: "Sign in",
  },
  pl: {
    title: "Zaloguj jako Jan Kowalski",
    reason: "Powód (np. numer zgłoszenia)",
    submit: "Zaloguj",
  },
};

const TARGET = { id: testId("u1"), name: "Jan Kowalski" };

function renderDialog(
  locale: SuspensionLocale,
  options: {
    serviceMode?: boolean;
    onOpenChange?: (open: boolean) => void;
  } = {},
) {
  const onOpenChange = options.onOpenChange ?? vi.fn();
  render(
    <TestIntlProvider locale={locale} messages={suspensionMessages[locale]}>
      <ServiceModeProvider
        active={options.serviceMode ?? false}
        organizationId={testId("org-7")}
        organizationName="Acme"
      >
        <ImpersonateUserDialog user={TARGET} open onOpenChange={onOpenChange} />
      </ServiceModeProvider>
    </TestIntlProvider>,
  );
  return onOpenChange;
}

async function typeReason(locale: SuspensionLocale, reason: string) {
  const user = userEvent.setup();
  const dialog = within(await screen.findByRole("dialog"));
  const field = dialog.getByLabelText(COPY[locale].reason, { exact: false });
  await user.click(field);
  await user.paste(reason);
  return { user, dialog };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockStart.mockResolvedValue({
    success: true,
    data: { userId: testId("u1") },
  });
});

describe("ImpersonateUserDialog", () => {
  it.each(LOCALES)(
    "renders the title with the user name in %s",
    async (locale) => {
      renderDialog(locale);

      const dialog = within(await screen.findByRole("dialog"));

      expect(dialog.getByText(COPY[locale].title)).toBeInTheDocument();
      expect(
        dialog.getByLabelText(COPY[locale].reason, { exact: false }),
      ).toBeInTheDocument();
    },
  );

  it.each(LOCALES)(
    "the submit button is disabled while the reason is empty in %s",
    async (locale) => {
      renderDialog(locale);

      const dialog = within(await screen.findByRole("dialog"));

      expect(
        dialog.getByRole("button", { name: COPY[locale].submit }),
      ).toBeDisabled();
      expect(mockStart).not.toHaveBeenCalled();
    },
  );

  it("the submit button stays disabled for a whitespace-only reason", async () => {
    renderDialog("en");

    const { dialog } = await typeReason("en", "    ");

    expect(dialog.getByRole("button", { name: "Sign in" })).toBeDisabled();
    expect(mockStart).not.toHaveBeenCalled();
  });

  it("the submit button becomes enabled once a reason is typed", async () => {
    renderDialog("en");

    const { dialog } = await typeReason("en", "TICKET-42");

    expect(dialog.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it.each(LOCALES)(
    "submits the trimmed reason once, goes to the home page and refreshes in %s",
    async (locale) => {
      const onOpenChange = renderDialog(locale);

      const { user, dialog } = await typeReason(locale, "  TICKET-42  ");
      await user.click(
        dialog.getByRole("button", { name: COPY[locale].submit }),
      );

      await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1));
      expect(mockStart.mock.calls[0]).toEqual([
        { userId: testId("u1"), reason: "TICKET-42" },
      ]);
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/"));
      expect(mockRefresh).toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledWith(false);
    },
  );

  it.each(LOCALES)(
    "a failed result shows its translated text and neither navigates nor closes in %s",
    async (locale) => {
      const message =
        locale === "en"
          ? "This account has no organization, so you cannot sign in as it"
          : "To konto nie należy do żadnej organizacji, więc nie można się pod nie podszyć";
      mockStart.mockResolvedValue({
        success: false,
        code: "users.impersonation-no-organization",
        error: message,
      });
      const onOpenChange = renderDialog(locale);

      const { user, dialog } = await typeReason(locale, "TICKET-42");
      await user.click(
        dialog.getByRole("button", { name: COPY[locale].submit }),
      );

      await waitFor(() =>
        expect(toastMock.error).toHaveBeenCalledWith(message),
      );
      expect(mockPush).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    },
  );

  it("in service mode the command waits for the confirmation and receives it", async () => {
    renderDialog("en", { serviceMode: true });

    const { user, dialog } = await typeReason("en", "TICKET-42");
    await user.click(dialog.getByRole("button", { name: "Sign in" }));
    const heading = await screen.findByText("Service mode");
    const alert = heading.closest('[role="alertdialog"]') as HTMLElement;
    expect(mockStart).not.toHaveBeenCalled();
    await user.click(within(alert).getByRole("button", { name: "Change" }));

    await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1));
    expect(mockStart).toHaveBeenCalledWith(
      { userId: testId("u1"), reason: "TICKET-42" },
      { serviceModeConfirmed: true, organizationId: testId("org-7") },
    );
  });

  it("cancelling the service mode dialog does not call the command or navigate", async () => {
    renderDialog("en", { serviceMode: true });

    const { user, dialog } = await typeReason("en", "TICKET-42");
    await user.click(dialog.getByRole("button", { name: "Sign in" }));
    const heading = await screen.findByText("Service mode");
    const alert = heading.closest('[role="alertdialog"]') as HTMLElement;
    await user.click(within(alert).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByText("Service mode")).toBeNull());
    expect(mockStart).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    expect(toastMock.error).not.toHaveBeenCalled();
  });
});
