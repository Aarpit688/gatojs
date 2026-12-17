import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/routing", () => ({
  redirect: vi.fn((args: unknown) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { args });
  }),
}));
vi.mock("@/gato.config", () => ({
  default: { app: { homePath: "/projects" } },
}));

import LocaleHomePage from "../page";

function visit(locale: string) {
  return LocaleHomePage({ params: Promise.resolve({ locale }) });
}

describe("locale home page with app.homePath set to /projects", () => {
  it("redirects an English visitor to /projects in the en locale", async () => {
    await expect(visit("en")).rejects.toMatchObject({
      args: { href: "/projects", locale: "en" },
    });
  });

  it("redirects a Polish visitor to /projects in the pl locale, leaving the prefix to the router", async () => {
    await expect(visit("pl")).rejects.toMatchObject({
      args: { href: "/projects", locale: "pl" },
    });
  });
});
