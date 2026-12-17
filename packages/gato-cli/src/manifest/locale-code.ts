export const LOCALE_CODE = /^[a-z]{2,3}(-([A-Z]{2}|[0-9]{3}))?$/;

const LOOSE_LOCALE_CODE = /^[a-z]{2,3}([-_]([a-z]{2}|[0-9]{3}))?$/i;

const GENERIC_HINT = 'use a language code like "en" or "pt-BR"';

function canonicalLocale(code: string): string | undefined {
  if (!LOOSE_LOCALE_CODE.test(code)) {
    return undefined;
  }
  return Intl.getCanonicalLocales(code.replaceAll("_", "-").toLowerCase())[0];
}

function isValidLocaleCode(code: string): boolean {
  return LOCALE_CODE.test(code) && code !== "und";
}

export function localeCodeProblem(code: string): string | null {
  const canonical = canonicalLocale(code);
  if (canonical === code && isValidLocaleCode(code)) {
    return null;
  }
  const hint =
    canonical && isValidLocaleCode(canonical)
      ? `use "${canonical}"`
      : GENERIC_HINT;
  return `invalid locale "${code}": ${hint}`;
}

export function localeIdentifier(code: string): string {
  return code
    .split("-")
    .map(
      (part) => `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`,
    )
    .join("");
}
