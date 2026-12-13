import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_COLORS, resolveEmailBranding } from "../email-branding";

const APP_URL = "https://app.example.com";
const APP_URL_SLASH = "https://app.example.com/";

const DEFAULTS = {
  background: "#f6f9fc",
  surface: "#ffffff",
  text: "#525f7f",
  muted: "#8898aa",
  accent: "#1a1a2e",
  border: "#e6ebf1",
};

const APP_LOGO = { src: "/logo.png", alt: "Acme", width: 120, height: 32 };

describe("DEFAULT_EMAIL_COLORS", () => {
  it("holds the colors the templates used before branding", () => {
    expect(DEFAULT_EMAIL_COLORS).toEqual(DEFAULTS);
  });
});

describe("resolveEmailBranding: defaults", () => {
  it("an empty branding resolves to no logo, the default colors and no footer", () => {
    expect(resolveEmailBranding({}, APP_URL)).toEqual({
      logo: null,
      colors: DEFAULTS,
      footer: {},
    });
  });

  it("an empty email block resolves like no block", () => {
    expect(resolveEmailBranding({ email: {} }, APP_URL)).toEqual({
      logo: null,
      colors: DEFAULTS,
      footer: {},
    });
  });
});

describe("resolveEmailBranding: email logo", () => {
  const emailLogo = { alt: "Acme mail", width: 200, height: 50 };

  it("a path src is resolved against APP_URL", () => {
    expect(
      resolveEmailBranding(
        { email: { logo: { ...emailLogo, src: "/mail-logo.png" } } },
        APP_URL_SLASH,
      ).logo,
    ).toEqual({
      src: "https://app.example.com/mail-logo.png",
      alt: "Acme mail",
      width: 200,
      height: 50,
    });
  });

  it("APP_URL without a trailing slash gives the same absolute src", () => {
    expect(
      resolveEmailBranding(
        { email: { logo: { ...emailLogo, src: "/mail-logo.png" } } },
        APP_URL,
      ).logo?.src,
    ).toBe("https://app.example.com/mail-logo.png");
  });

  it("an https src is left unchanged", () => {
    expect(
      resolveEmailBranding(
        {
          email: {
            logo: { ...emailLogo, src: "https://cdn.example.com/l.png" },
          },
        },
        APP_URL,
      ).logo?.src,
    ).toBe("https://cdn.example.com/l.png");
  });

  it("the email logo wins over a raster app logo", () => {
    expect(
      resolveEmailBranding(
        {
          logo: APP_LOGO,
          email: { logo: { ...emailLogo, src: "/mail-logo.png" } },
        },
        APP_URL,
      ).logo,
    ).toEqual({
      src: "https://app.example.com/mail-logo.png",
      alt: "Acme mail",
      width: 200,
      height: 50,
    });
  });

  it("the email logo is used when the app logo is an SVG", () => {
    expect(
      resolveEmailBranding(
        {
          logo: { ...APP_LOGO, src: "/logo.svg" },
          email: { logo: { ...emailLogo, src: "/mail-logo.png" } },
        },
        APP_URL,
      ).logo?.src,
    ).toBe("https://app.example.com/mail-logo.png");
  });

  it("an APP_URL ending in several slashes still gives a single slash before the path", () => {
    expect(
      resolveEmailBranding(
        { email: { logo: { ...emailLogo, src: "/logo.png" } } },
        "https://x.test//",
      ).logo?.src,
    ).toBe("https://x.test/logo.png");
  });

  test.prop([
    fc.stringMatching(
      /^[a-z0-9][a-z0-9_-]{0,10}(\/[a-z0-9_-]{1,10}){0,2}\.png$/,
    ),
    fc.constantFrom(APP_URL, APP_URL_SLASH),
  ])(
    "every path src becomes APP_URL plus one slash plus the path, never a double slash",
    (rest, appUrl) => {
      expect(
        resolveEmailBranding(
          { email: { logo: { ...emailLogo, src: `/${rest}` } } },
          appUrl,
        ).logo?.src,
      ).toBe(`https://app.example.com/${rest}`);
    },
  );
});

describe("resolveEmailBranding: app logo fallback", () => {
  it("a PNG app logo becomes the email logo with an absolute src and the same alt and size", () => {
    expect(resolveEmailBranding({ logo: APP_LOGO }, APP_URL).logo).toEqual({
      src: "https://app.example.com/logo.png",
      alt: "Acme",
      width: 120,
      height: 32,
    });
  });

  it("the fallback works against APP_URL with a trailing slash", () => {
    expect(
      resolveEmailBranding({ logo: APP_LOGO }, APP_URL_SLASH).logo?.src,
    ).toBe("https://app.example.com/logo.png");
  });

  it("an SVG app logo is not used", () => {
    expect(
      resolveEmailBranding({ logo: { ...APP_LOGO, src: "/logo.svg" } }, APP_URL)
        .logo,
    ).toBeNull();
  });

  it("an upper case .SVG app logo is not used", () => {
    expect(
      resolveEmailBranding({ logo: { ...APP_LOGO, src: "/logo.SVG" } }, APP_URL)
        .logo,
    ).toBeNull();
  });

  it("a name that ends in .svg after another raster extension is not used", () => {
    expect(
      resolveEmailBranding(
        { logo: { ...APP_LOGO, src: "/logo.png.svg" } },
        APP_URL,
      ).logo,
    ).toBeNull();
  });

  it("a name that ends in a raster extension after .svg is used", () => {
    expect(
      resolveEmailBranding(
        { logo: { ...APP_LOGO, src: "/logo.svg.png" } },
        APP_URL,
      ).logo?.src,
    ).toBe("https://app.example.com/logo.svg.png");
  });

  test.prop([fc.constantFrom("png", "PNG", "jpeg", "webp", "gif")])(
    "the raster extension .%s is used",
    (extension) => {
      expect(
        resolveEmailBranding(
          { logo: { ...APP_LOGO, src: `/logo.${extension}` } },
          APP_URL,
        ).logo?.src,
      ).toBe(`https://app.example.com/logo.${extension}`);
    },
  );
});

describe("resolveEmailBranding: colors", () => {
  it("one configured color replaces only its default", () => {
    expect(
      resolveEmailBranding(
        { email: { colors: { accent: "#0a7cff" } } },
        APP_URL,
      ).colors,
    ).toEqual({ ...DEFAULTS, accent: "#0a7cff" });
  });

  it("two configured colors replace two defaults and keep the rest", () => {
    expect(
      resolveEmailBranding(
        { email: { colors: { background: "#000000", muted: "#111111" } } },
        APP_URL,
      ).colors,
    ).toEqual({
      background: "#000000",
      surface: "#ffffff",
      text: "#525f7f",
      muted: "#111111",
      accent: "#1a1a2e",
      border: "#e6ebf1",
    });
  });

  test.prop([
    fc.constantFrom(
      "background",
      "surface",
      "text",
      "muted",
      "accent",
      "border",
    ),
    fc.stringMatching(/^#[0-9a-f]{6}$/),
  ])("the configured %s color is returned as given", (name, hex) => {
    const resolved = resolveEmailBranding(
      { email: { colors: { [name]: hex } } },
      APP_URL,
    ).colors;
    expect(resolved).toEqual({ ...DEFAULTS, [name]: hex });
  });
});

describe("resolveEmailBranding: footer", () => {
  it("the footer per locale is passed through", () => {
    expect(
      resolveEmailBranding(
        {
          email: {
            footer: { en: "Acme Inc, 1 Main St", pl: "Acme Sp. z o.o." },
          },
        },
        APP_URL,
      ).footer,
    ).toEqual({ en: "Acme Inc, 1 Main St", pl: "Acme Sp. z o.o." });
  });

  it("a footer of one locale leaves the other locale absent", () => {
    expect(
      resolveEmailBranding({ email: { footer: { pl: "Acme" } } }, APP_URL)
        .footer,
    ).toEqual({ pl: "Acme" });
  });
});
