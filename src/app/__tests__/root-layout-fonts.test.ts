import { describe, expect, it, vi } from "vitest";

vi.mock("@/gato.config", () => ({ default: {} }));
vi.mock("@/shared/config/project", () => ({
  project: { name: "Gato Project", slug: "gato-project" },
}));
vi.mock("@/i18n/config", () => ({
  locales: ["pl", "en"],
  defaultLocale: "pl",
}));
vi.mock("@/env", () => ({
  env: { APP_URL: "https://app.example.com", TARGET_ENV: "test" },
}));
vi.mock("next-intl/server", () => ({
  getLocale: vi.fn(async () => "pl"),
}));
vi.mock("@/gato.fonts", () => ({ fontVariables: "font-x" }));
vi.mock("@/app/fonts/fonts", () => ({ fontVariables: "font-core" }));

type HtmlElement = { type: unknown; props: { className?: string } };

async function renderRootHtml(): Promise<HtmlElement> {
  const layout = (await import("../layout")) as {
    default: (props: { children: unknown }) => Promise<HtmlElement>;
  };
  return layout.default({ children: null });
}

describe("root layout fonts", () => {
  it("puts the font variables from src/gato.fonts.ts on <html>", async () => {
    const html = await renderRootHtml();

    expect(html.type).toBe("html");
    expect(html.props.className?.split(" ")).toContain("font-x");
  });

  it("does not read the core font module directly", async () => {
    const html = await renderRootHtml();

    expect(html.props.className?.split(" ")).not.toContain("font-core");
  });
});
