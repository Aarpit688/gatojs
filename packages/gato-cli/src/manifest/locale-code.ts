export const LOCALE_CODE = /^[a-z]{2,3}(-([A-Z]{2}|[0-9]{3}))?$/;

const GENERIC_HINT = 'use a language code like "en" or "pt-BR"';

function canonicalForm(code: string): string | null {
  const [language, region, ...rest] = code.replace("_", "-").split("-");
  if (!language || rest.length > 0) {
    return null;
  }
  const canonical = region
    ? `${language.toLowerCase()}-${region.toUpperCase()}`
    : language.toLowerCase();
  return LOCALE_CODE.test(canonical) ? canonical : null;
}

export function localeCodeProblem(code: string): string | null {
  if (LOCALE_CODE.test(code)) {
    return null;
  }
  const canonical = canonicalForm(code);
  return `invalid locale "${code}": ${canonical ? `use "${canonical}"` : GENERIC_HINT}`;
}

export function localeIdentifier(code: string): string {
  return code
    .split("-")
    .map(
      (part) => `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`,
    )
    .join("");
}
