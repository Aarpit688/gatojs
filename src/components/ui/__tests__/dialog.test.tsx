import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TestIntlProvider } from "@/test/intl";
import corePl from "@/app/messages/pl.json";
import coreEn from "@/app/messages/en.json";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "../dialog";

function inLocale(locale: "pl" | "en", ui: React.ReactElement) {
  return render(
    <TestIntlProvider
      locale={locale}
      messages={locale === "pl" ? corePl : coreEn}
    >
      {ui}
    </TestIntlProvider>,
  );
}

function OpenDialog({
  closeButtonInContent,
  closeButtonInFooter,
}: {
  closeButtonInContent: boolean;
  closeButtonInFooter: boolean;
}) {
  return (
    <Dialog open>
      <DialogContent showCloseButton={closeButtonInContent}>
        <DialogTitle>Title</DialogTitle>
        <DialogDescription>Description</DialogDescription>
        <DialogFooter showCloseButton={closeButtonInFooter} />
      </DialogContent>
    </Dialog>
  );
}

describe("DialogContent close button", () => {
  it("is named Close in en", () => {
    inLocale(
      "en",
      <OpenDialog closeButtonInContent closeButtonInFooter={false} />,
    );

    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("is named Zamknij in pl", () => {
    inLocale(
      "pl",
      <OpenDialog closeButtonInContent closeButtonInFooter={false} />,
    );

    expect(screen.getByRole("button", { name: "Zamknij" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });
});

describe("DialogFooter close button", () => {
  it("says Close in en", () => {
    inLocale(
      "en",
      <OpenDialog closeButtonInContent={false} closeButtonInFooter />,
    );

    expect(screen.getByRole("button", { name: "Close" })).toHaveTextContent(
      "Close",
    );
  });

  it("says Zamknij in pl", () => {
    inLocale(
      "pl",
      <OpenDialog closeButtonInContent={false} closeButtonInFooter />,
    );

    expect(screen.getByRole("button", { name: "Zamknij" })).toHaveTextContent(
      "Zamknij",
    );
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });
});
