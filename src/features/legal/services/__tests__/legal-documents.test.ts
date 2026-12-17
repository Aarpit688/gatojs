import { afterEach, describe, expect, it, vi } from "vitest";
import { fc, test } from "@fast-check/vitest";
import {
  LegalDocumentMissingError,
  resolveLegalDocument,
  type LegalDocumentLoaders,
  type LegalDocumentModule,
} from "../legal-documents";

const { ShippedTermsPl, ShippedTermsEn, i18nConfig } = vi.hoisted(() => ({
  ShippedTermsPl: () => null,
  ShippedTermsEn: () => null,
  i18nConfig: { defaultLocale: "pl", locales: ["pl", "en"] },
}));

vi.mock("@/i18n/config", () => ({
  get locales() {
    return i18nConfig.locales;
  },
  get defaultLocale() {
    return i18nConfig.defaultLocale;
  },
}));

vi.mock("../../content", () => ({
  legalDocuments: {
    terms: {
      pl: async () => ({ default: ShippedTermsPl, updatedAt: "2026-05-05" }),
      en: async () => ({ default: ShippedTermsEn, updatedAt: "2026-06-06" }),
    },
    privacy: {},
  },
}));

function useGermanProject() {
  i18nConfig.defaultLocale = "de";
  i18nConfig.locales = ["de", "en"];
}

afterEach(() => {
  i18nConfig.defaultLocale = "pl";
  i18nConfig.locales = ["pl", "en"];
});

function TermsPl() {
  return null;
}
function TermsEn() {
  return null;
}
function TermsDe() {
  return null;
}
function PrivacyPl() {
  return null;
}

function setup() {
  const termsPl = vi.fn(async (): Promise<LegalDocumentModule> => ({
    default: TermsPl,
    updatedAt: "2026-01-10",
  }));
  const termsEn = vi.fn(async (): Promise<LegalDocumentModule> => ({
    default: TermsEn,
    updatedAt: "2026-02-20",
  }));
  const privacyPl = vi.fn(async (): Promise<LegalDocumentModule> => ({
    default: PrivacyPl,
    updatedAt: "2026-03-30",
  }));
  const loaders: LegalDocumentLoaders = {
    terms: { pl: termsPl, en: termsEn },
    privacy: { pl: privacyPl },
  };
  return { loaders, termsPl, termsEn, privacyPl };
}

function germanSetup() {
  const termsDe = vi.fn(async (): Promise<LegalDocumentModule> => ({
    default: TermsDe,
    updatedAt: "2026-04-15",
  }));
  const termsEn = vi.fn(async (): Promise<LegalDocumentModule> => ({
    default: TermsEn,
    updatedAt: "2026-02-20",
  }));
  const loaders: LegalDocumentLoaders = {
    terms: { de: termsDe, en: termsEn },
    privacy: {},
  };
  return { loaders, termsDe, termsEn };
}

describe("resolveLegalDocument", () => {
  it("returns the document in the requested locale when it exists", async () => {
    const { loaders } = setup();

    await expect(
      resolveLegalDocument("terms", "en", loaders, ["pl"]),
    ).resolves.toEqual({
      Content: TermsEn,
      updatedAt: "2026-02-20",
      locale: "en",
    });
  });

  it("returns the pl document for a pl request with the default fallbacks", async () => {
    const { loaders } = setup();

    await expect(resolveLegalDocument("terms", "pl", loaders)).resolves.toEqual(
      {
        Content: TermsPl,
        updatedAt: "2026-01-10",
        locale: "pl",
      },
    );
  });

  it("loads only the requested locale when it exists, not the fallback", async () => {
    const { loaders, termsPl, termsEn, privacyPl } = setup();

    await resolveLegalDocument("terms", "en", loaders, ["pl"]);

    expect(termsEn).toHaveBeenCalledTimes(1);
    expect(termsPl).not.toHaveBeenCalled();
    expect(privacyPl).not.toHaveBeenCalled();
  });

  it("falls back to the first fallback locale when the requested one has no file", async () => {
    const { loaders } = setup();

    await expect(
      resolveLegalDocument("privacy", "en", loaders, ["pl"]),
    ).resolves.toEqual({
      Content: PrivacyPl,
      updatedAt: "2026-03-30",
      locale: "pl",
    });
  });

  it("falls back to en when neither the request nor the default locale has a file", async () => {
    const { loaders, termsPl, termsEn } = setup();

    await expect(
      resolveLegalDocument("terms", "de", loaders, ["de", "en"]),
    ).resolves.toEqual({
      Content: TermsEn,
      updatedAt: "2026-02-20",
      locale: "en",
    });
    expect(termsEn).toHaveBeenCalledTimes(1);
    expect(termsPl).not.toHaveBeenCalled();
  });

  it("prefers the default locale over en for an unknown request locale", async () => {
    const { loaders, termsDe, termsEn } = germanSetup();

    await expect(
      resolveLegalDocument("terms", "cs", loaders, ["de", "en"]),
    ).resolves.toEqual({
      Content: TermsDe,
      updatedAt: "2026-04-15",
      locale: "de",
    });
    expect(termsDe).toHaveBeenCalledTimes(1);
    expect(termsEn).not.toHaveBeenCalled();
  });

  it("tries the fallbacks in the order given", async () => {
    const { loaders } = germanSetup();

    await expect(
      resolveLegalDocument("terms", "cs", loaders, ["en", "de"]),
    ).resolves.toMatchObject({ Content: TermsEn, locale: "en" });
  });

  it("uses the default locale as the fallback when none is given", async () => {
    const { loaders } = setup();

    await expect(
      resolveLegalDocument("privacy", "en", loaders),
    ).resolves.toEqual({
      Content: PrivacyPl,
      updatedAt: "2026-03-30",
      locale: "pl",
    });
  });

  it("in a de project without a German document shows the English one by default", async () => {
    useGermanProject();
    const { loaders } = setup();

    await expect(resolveLegalDocument("terms", "de", loaders)).resolves.toEqual(
      {
        Content: TermsEn,
        updatedAt: "2026-02-20",
        locale: "en",
      },
    );
  });

  it("in a de project prefers the German document over English for another request locale by default", async () => {
    useGermanProject();
    const { loaders, termsEn } = germanSetup();

    await expect(resolveLegalDocument("terms", "cs", loaders)).resolves.toEqual(
      {
        Content: TermsDe,
        updatedAt: "2026-04-15",
        locale: "de",
      },
    );
    expect(termsEn).not.toHaveBeenCalled();
  });

  it("in a de project reports the request locale and en when nothing matches by default", async () => {
    useGermanProject();
    const loaders: LegalDocumentLoaders = {
      terms: {
        pl: async () => ({ default: TermsPl, updatedAt: "2026-01-10" }),
      },
      privacy: {},
    };

    const error = await resolveLegalDocument("terms", "de", loaders).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(LegalDocumentMissingError);
    expect((error as Error).message).toBe(
      'No legal document "terms" for locale de, en',
    );
  });

  it("does not mix documents: privacy in pl is not the terms in pl", async () => {
    const { loaders, termsPl } = setup();

    const resolved = await resolveLegalDocument("privacy", "pl", loaders, [
      "pl",
    ]);

    expect(resolved.Content).toBe(PrivacyPl);
    expect(termsPl).not.toHaveBeenCalled();
  });

  it("rejects with LegalDocumentMissingError listing each tried locale once", async () => {
    const loaders: LegalDocumentLoaders = {
      terms: {
        pl: async () => ({ default: TermsPl, updatedAt: "2026-01-10" }),
      },
      privacy: {},
    };

    const error = await resolveLegalDocument("terms", "de", loaders, [
      "de",
      "en",
    ]).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(LegalDocumentMissingError);
    expect((error as Error).message).toBe(
      'No legal document "terms" for locale de, en',
    );
    expect((error as Error).name).toBe("LegalDocumentMissingError");
  });

  it("rejects listing the request locale and then the fallbacks in order", async () => {
    const loaders: LegalDocumentLoaders = { terms: {}, privacy: {} };

    const error = await resolveLegalDocument("terms", "cs", loaders, [
      "de",
      "en",
    ]).catch((caught: unknown) => caught);

    expect((error as Error).message).toBe(
      'No legal document "terms" for locale cs, de, en',
    );
  });

  it("rejects when only the other document exists", async () => {
    const loaders: LegalDocumentLoaders = {
      terms: {},
      privacy: {
        pl: async () => ({ default: PrivacyPl, updatedAt: "2026-03-30" }),
      },
    };

    await expect(
      resolveLegalDocument("terms", "pl", loaders, ["pl"]),
    ).rejects.toBeInstanceOf(LegalDocumentMissingError);
  });

  it("without loaders reads the content map and falls back to pl for an unknown locale", async () => {
    await expect(resolveLegalDocument("terms", "de")).resolves.toEqual({
      Content: ShippedTermsPl,
      updatedAt: "2026-05-05",
      locale: "pl",
    });
  });

  it("without loaders in a de project falls back to the English seed document", async () => {
    useGermanProject();

    await expect(resolveLegalDocument("terms", "de")).resolves.toEqual({
      Content: ShippedTermsEn,
      updatedAt: "2026-06-06",
      locale: "en",
    });
  });

  test.prop([fc.stringMatching(/^[a-z]{2}$/)])(
    "any two-letter request locale resolves when an English document exists",
    async (locale) => {
      useGermanProject();
      const loaders: LegalDocumentLoaders = {
        terms: {
          en: async () => ({ default: TermsEn, updatedAt: "2026-02-20" }),
        },
        privacy: {},
      };

      await expect(
        resolveLegalDocument("terms", locale, loaders),
      ).resolves.toMatchObject({ Content: TermsEn, locale: "en" });
    },
  );
});
