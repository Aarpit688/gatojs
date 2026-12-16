import { fc, test } from "@fast-check/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GatoConfig } from "@/shared/lib/modules/gato-config";

const configFile = vi.hoisted(() => ({}) as Record<string, unknown>);

vi.mock("@/gato.config", () => ({ default: configFile }));
vi.mock("@/shared/config/project", () => ({
  project: { name: "Gato Project", slug: "gato-project" },
}));

import { appMetadataOf, appNameOf } from "../identity";

const BASE = {
  fallbackName: "Gato Project",
  locale: "en",
  defaultLocale: "pl",
  appUrl: "https://app.example.com",
};

function metadataFor(config: GatoConfig, locale = "en") {
  return appMetadataOf({ ...BASE, config, locale });
}

describe("appNameOf", () => {
  it("returns the fallback when the config has no app name", () => {
    expect(appNameOf({}, "Gato Project")).toBe("Gato Project");
  });

  it("returns the fallback when the config has app settings but no name", () => {
    expect(appNameOf({ app: { titleTemplate: "%s" } }, "Gato Project")).toBe(
      "Gato Project",
    );
  });

  it("returns the configured app name instead of the fallback", () => {
    expect(appNameOf({ app: { name: "Acme" } }, "Gato Project")).toBe("Acme");
  });

  test.prop([
    fc.string({ minLength: 1, maxLength: 60 }).filter((s) => s.trim() !== ""),
    fc.string({ minLength: 1 }),
  ])("a configured name always wins over any fallback", (name, fallback) => {
    expect(appNameOf({ app: { name } }, fallback)).toBe(name);
  });

  test.prop([fc.string({ minLength: 1 })])(
    "without a configured name the fallback is returned unchanged",
    (fallback) => {
      expect(appNameOf({}, fallback)).toBe(fallback);
    },
  );
});

describe("appName", () => {
  beforeEach(() => {
    delete configFile.app;
    vi.resetModules();
  });

  it("falls back to the creation-time project name when gato.config.ts sets no name", async () => {
    const { appName } = await import("../identity");

    expect(appName()).toBe("Gato Project");
  });

  it("returns app.name from gato.config.ts", async () => {
    configFile.app = { name: "Acme" };
    const { appName } = await import("../identity");

    expect(appName()).toBe("Acme");
  });
});

describe("appMetadataOf", () => {
  it("builds the title, the locale description and the metadata base", () => {
    expect(
      metadataFor({
        app: {
          name: "Acme",
          description: { pl: "Opis", en: "Description" },
        },
      }),
    ).toEqual({
      title: { default: "Acme", template: "%s · Acme" },
      description: "Description",
      metadataBase: new URL("https://app.example.com"),
    });
  });

  it("uses the creation-time name in the title and template without app.name", () => {
    expect(metadataFor({})).toEqual({
      title: { default: "Gato Project", template: "%s · Gato Project" },
      metadataBase: new URL("https://app.example.com"),
    });
  });

  it("metadataBase is the APP_URL passed in", () => {
    const metadata = appMetadataOf({
      ...BASE,
      config: {},
      appUrl: "https://crm.acme.test",
    });

    expect(metadata.metadataBase).toEqual(new URL("https://crm.acme.test"));
    expect(String(metadata.metadataBase)).toBe("https://crm.acme.test/");
  });

  it("picks the Polish description for the pl locale", () => {
    expect(
      metadataFor(
        {
          app: {
            name: "Acme",
            description: { pl: "Opis", en: "Description" },
          },
        },
        "pl",
      ).description,
    ).toBe("Opis");
  });

  it("falls back to the default locale description when the locale has none", () => {
    expect(
      metadataFor({ app: { name: "Acme", description: { pl: "Opis" } } }, "en")
        .description,
    ).toBe("Opis");
  });

  it("uses a plain string description for every locale", () => {
    const config: GatoConfig = { app: { name: "Acme", description: "Plain" } };

    expect(metadataFor(config, "en").description).toBe("Plain");
    expect(metadataFor(config, "pl").description).toBe("Plain");
  });

  it("has no description key without a configured description", () => {
    expect(metadataFor({ app: { name: "Acme" } })).not.toHaveProperty(
      "description",
    );
  });

  it("uses the configured title template", () => {
    expect(
      metadataFor({ app: { name: "Acme", titleTemplate: "Acme | %s" } }).title,
    ).toEqual({ default: "Acme", template: "Acme | %s" });
  });

  it("uses the configured title template with the creation-time name as default title", () => {
    expect(
      metadataFor({ app: { titleTemplate: "%s - Portal" } }).title,
    ).toEqual({ default: "Gato Project", template: "%s - Portal" });
  });

  it("maps the icon and apple icon to urls with sizes", () => {
    expect(
      metadataFor({
        app: {
          name: "Acme",
          icons: {
            icon: { src: "/icon.png", width: 32, height: 32 },
            apple: { src: "/apple.png", width: 180, height: 180 },
          },
        },
      }).icons,
    ).toEqual({
      icon: [{ url: "/icon.png", sizes: "32x32" }],
      apple: [{ url: "/apple.png", sizes: "180x180" }],
    });
  });

  it("writes sizes as width x height for a non-square https icon", () => {
    expect(
      metadataFor({
        app: {
          icons: {
            icon: {
              src: "https://cdn.acme.test/icon.png",
              width: 48,
              height: 32,
            },
          },
        },
      }).icons,
    ).toEqual({
      icon: [{ url: "https://cdn.acme.test/icon.png", sizes: "48x32" }],
    });
  });

  it("builds the Open Graph site name and image with the app name as alt", () => {
    expect(
      metadataFor({
        app: {
          name: "Acme",
          openGraph: { image: { src: "/og.png", width: 1200, height: 630 } },
        },
      }).openGraph,
    ).toEqual({
      siteName: "Acme",
      images: [{ url: "/og.png", width: 1200, height: 630, alt: "Acme" }],
    });
  });

  it("keeps the configured Open Graph image alt", () => {
    expect(
      metadataFor({
        app: {
          name: "Acme",
          openGraph: {
            image: { src: "/og.png", width: 1200, height: 630, alt: "Logo" },
          },
        },
      }).openGraph,
    ).toEqual({
      siteName: "Acme",
      images: [{ url: "/og.png", width: 1200, height: 630, alt: "Logo" }],
    });
  });

  it("uses the creation-time name as Open Graph site name and alt without app.name", () => {
    expect(
      metadataFor({
        app: {
          openGraph: { image: { src: "/og.png", width: 1200, height: 630 } },
        },
      }).openGraph,
    ).toEqual({
      siteName: "Gato Project",
      images: [
        { url: "/og.png", width: 1200, height: 630, alt: "Gato Project" },
      ],
    });
  });

  test.prop([
    fc.string({ minLength: 1, maxLength: 60 }).filter((s) => s.trim() !== ""),
  ])("the default title is the configured name", (name) => {
    expect(metadataFor({ app: { name } }).title).toMatchObject({
      default: name,
    });
  });
});
