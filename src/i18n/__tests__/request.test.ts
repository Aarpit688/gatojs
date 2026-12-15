import { afterEach, describe, expect, it, vi } from "vitest";

type RequestConfig = (input: {
  requestLocale: Promise<string | undefined>;
}) => Promise<{ locale: string; messages: Record<string, unknown> }>;

async function loadRequestConfig(): Promise<RequestConfig> {
  vi.resetModules();
  vi.doMock("next-intl/server", () => ({
    getRequestConfig: (config: RequestConfig) => config,
  }));
  vi.doMock("@/i18n/routing", () => ({
    routing: { locales: ["pl", "en"], defaultLocale: "pl" },
  }));
  vi.doMock("@/server-registry.generated", () => ({
    coreMessages: {
      en: async () => ({ common: { save: "Save" } }),
      pl: async () => ({ common: { save: "Zapisz" } }),
    },
    moduleMessages: { en: [], pl: [] },
    messageNamespaces: [],
    projectMessageOverrides: async () => ({
      default: { pl: { common: { save: "Zachowaj" } } },
    }),
  }));
  return (await import("../request")).default as unknown as RequestConfig;
}

afterEach(() => {
  vi.doUnmock("next-intl/server");
  vi.doUnmock("@/i18n/routing");
  vi.doUnmock("@/server-registry.generated");
});

describe("request config", () => {
  it("falls back to the default locale and loads its overridden messages for an unsupported locale", async () => {
    const config = await loadRequestConfig();

    expect(await config({ requestLocale: Promise.resolve("de") })).toEqual({
      locale: "pl",
      messages: { common: { save: "Zachowaj" } },
    });
  });

  it("falls back to the default locale when no locale is requested", async () => {
    const config = await loadRequestConfig();

    expect(await config({ requestLocale: Promise.resolve(undefined) })).toEqual(
      {
        locale: "pl",
        messages: { common: { save: "Zachowaj" } },
      },
    );
  });

  it("loads the messages of a supported requested locale", async () => {
    const config = await loadRequestConfig();

    expect(await config({ requestLocale: Promise.resolve("en") })).toEqual({
      locale: "en",
      messages: { common: { save: "Save" } },
    });
  });
});
