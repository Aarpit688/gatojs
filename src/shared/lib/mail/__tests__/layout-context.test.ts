import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { resolveLayoutContext } from "../layout-context";

const APP_URL = "https://app.example.com";

const DEFAULT_COLORS = {
  background: "#f6f9fc",
  surface: "#ffffff",
  text: "#525f7f",
  muted: "#8898aa",
  accent: "#1a1a2e",
  border: "#e6ebf1",
};

function resolve(
  overrides: Partial<Parameters<typeof resolveLayoutContext>[0]> = {},
) {
  return resolveLayoutContext({
    locale: "en",
    organizationName: null,
    branding: {},
    appUrl: APP_URL,
    projectName: "Gato Project",
    ...overrides,
  });
}

describe("resolveLayoutContext", () => {
  it("resolves an empty branding to the default colors, no logo and the project name as footer", () => {
    expect(resolve()).toEqual({
      projectName: "Gato Project",
      organizationName: null,
      logo: null,
      colors: DEFAULT_COLORS,
      footer: "Gato Project",
    });
  });

  it("carries the organization name through", () => {
    expect(resolve({ organizationName: "Acme" }).organizationName).toBe("Acme");
  });

  it("falls back to the project name when the footer map is empty", () => {
    expect(resolve({ branding: { email: { footer: {} } } }).footer).toBe(
      "Gato Project",
    );
  });

  it("uses the footer of the requested locale", () => {
    expect(
      resolve({
        locale: "pl",
        branding: { email: { footer: { pl: "Stopka" } } },
      }).footer,
    ).toBe("Stopka");
  });

  it("prefers the locale footer over the English one", () => {
    expect(
      resolve({
        locale: "pl",
        branding: { email: { footer: { pl: "Stopka", en: "Footer" } } },
      }).footer,
    ).toBe("Stopka");
  });

  it("falls back to the default locale footer when the requested locale has none", () => {
    expect(
      resolve({
        locale: "en",
        projectName: "Acme",
        branding: { email: { footer: { pl: "Stopka" } } },
      }).footer,
    ).toBe("Stopka");
  });

  it("uses the requested locale footer when the default locale has one too", () => {
    expect(
      resolve({
        locale: "en",
        projectName: "Acme",
        branding: { email: { footer: { pl: "Stopka", en: "Footer" } } },
      }).footer,
    ).toBe("Footer");
  });

  it("uses the requested locale footer when only that locale has one", () => {
    expect(
      resolve({
        locale: "en",
        projectName: "Acme",
        branding: { email: { footer: { en: "Footer" } } },
      }).footer,
    ).toBe("Footer");
  });

  it("falls back to the project name without branding", () => {
    expect(
      resolve({ locale: "en", projectName: "Acme", branding: {} }).footer,
    ).toBe("Acme");
  });

  it("does not fall back to the English footer when the default locale has none", () => {
    expect(
      resolve({
        locale: "pl",
        projectName: "Acme",
        branding: { email: { footer: { en: "Acme Ltd, 1 Main St" } } },
      }).footer,
    ).toBe("Acme");
  });

  it("makes a root-relative logo absolute against the app URL", () => {
    expect(
      resolve({
        branding: {
          email: {
            logo: {
              src: "/mail-logo.png",
              alt: "Acme",
              width: 120,
              height: 40,
            },
          },
        },
      }).logo,
    ).toEqual({
      src: "https://app.example.com/mail-logo.png",
      alt: "Acme",
      width: 120,
      height: 40,
    });
  });

  it("does not double the slash when the app URL ends with one", () => {
    expect(
      resolve({
        appUrl: "https://app.example.com/",
        branding: {
          email: {
            logo: {
              src: "/mail-logo.png",
              alt: "Acme",
              width: 120,
              height: 40,
            },
          },
        },
      }).logo?.src,
    ).toBe("https://app.example.com/mail-logo.png");
  });

  it("does not use an SVG app logo", () => {
    expect(
      resolve({
        branding: {
          logo: { src: "/logo.svg", alt: "Acme", width: 120, height: 40 },
        },
      }).logo,
    ).toBeNull();
  });

  it("uses a raster app logo as the fallback", () => {
    expect(
      resolve({
        branding: {
          logo: { src: "/logo.png", alt: "Acme", width: 120, height: 40 },
        },
      }).logo?.src,
    ).toBe("https://app.example.com/logo.png");
  });

  it("overrides only the configured colors", () => {
    expect(
      resolve({ branding: { email: { colors: { accent: "#0a7cff" } } } })
        .colors,
    ).toEqual({ ...DEFAULT_COLORS, accent: "#0a7cff" });
  });

  test.prop([fc.stringMatching(/^[A-Za-z][A-Za-z0-9 ]{0,40}$/)])(
    "defaults the footer to any project name",
    (projectName) => {
      expect(resolve({ projectName }).footer).toBe(projectName);
    },
  );
});
