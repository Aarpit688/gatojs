import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { TestIntlProvider } from "@/test/intl";
import corePl from "@/app/messages/pl.json";
import coreEn from "@/app/messages/en.json";
import { DataTable, DataTablePagination, type ColumnDef } from "../data-table";

interface Row {
  name: string;
}

const COLUMNS: ColumnDef<Row>[] = [{ accessorKey: "name", header: "Name" }];
const ROWS: Row[] = [{ name: "Alpha" }];

const PAGINATION = {
  page: 1,
  pageSize: 10,
  total: 42,
  onPageChange: vi.fn(),
  onPageSizeChange: vi.fn(),
};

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

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = () => {};
});

describe("DataTable default empty message", () => {
  it("shows No results in en", () => {
    inLocale("en", <DataTable columns={COLUMNS} data={[]} />);

    expect(screen.getByText("No results")).toBeInTheDocument();
  });

  it("shows Brak wyników in pl", () => {
    inLocale("pl", <DataTable columns={COLUMNS} data={[]} />);

    expect(screen.getByText("Brak wyników")).toBeInTheDocument();
  });

  it("shows the explicit emptyMessage instead of the default", () => {
    inLocale(
      "en",
      <DataTable columns={COLUMNS} data={[]} emptyMessage="Nothing here" />,
    );

    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(screen.queryByText("No results")).not.toBeInTheDocument();
  });

  it("does not show the empty message when there are rows", () => {
    inLocale("en", <DataTable columns={COLUMNS} data={ROWS} />);

    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.queryByText("No results")).not.toBeInTheDocument();
  });
});

describe("DataTablePagination default labels", () => {
  it("uses English labels in en", () => {
    inLocale("en", <DataTablePagination {...PAGINATION} />);

    expect(screen.getByText("1–10 of 42")).toBeInTheDocument();
    expect(screen.getByText("Rows per page")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });

  it("uses Polish labels in pl", () => {
    inLocale("pl", <DataTablePagination {...PAGINATION} />);

    expect(screen.getByText("1–10 z 42")).toBeInTheDocument();
    expect(screen.getByText("Wierszy na stronę")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Poprzednia" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Następna" })).toBeEnabled();
  });

  it("shows the last partial range", () => {
    inLocale("en", <DataTablePagination {...PAGINATION} page={5} />);

    expect(screen.getByText("41–42 of 42")).toBeInTheDocument();
  });

  it("explicit label props win over the defaults", () => {
    inLocale(
      "en",
      <DataTablePagination
        {...PAGINATION}
        previousLabel="Back"
        nextLabel="Forward"
        pageSizeLabel="Per page"
        resultsLabel={(from, to, total) => `${from} to ${to} (${total})`}
      />,
    );

    expect(screen.getByRole("button", { name: "Forward" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
    expect(screen.getByText("Per page")).toBeInTheDocument();
    expect(screen.getByText("1 to 10 (42)")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Next" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Rows per page")).not.toBeInTheDocument();
    expect(screen.queryByText("1–10 of 42")).not.toBeInTheDocument();
  });
});

describe("DataTable pagination footer", () => {
  it("uses the translated defaults in pl", () => {
    inLocale(
      "pl",
      <DataTable columns={COLUMNS} data={ROWS} pagination={PAGINATION} />,
    );

    expect(screen.getByText("1–10 z 42")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Następna" }),
    ).toBeInTheDocument();
  });

  it("passes explicit labels through to the footer", () => {
    inLocale(
      "en",
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        pagination={PAGINATION}
        nextLabel="Forward"
        previousLabel="Back"
        pageSizeLabel="Per page"
        resultsLabel={(from, to, total) => `${from} to ${to} (${total})`}
      />,
    );

    expect(screen.getByRole("button", { name: "Forward" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
    expect(screen.getByText("Per page")).toBeInTheDocument();
    expect(screen.getByText("1 to 10 (42)")).toBeInTheDocument();
  });
});
