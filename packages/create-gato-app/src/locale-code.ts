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

export function localesProblem(codes: readonly string[]): string | null {
  const problems = codes
    .map(localeCodeProblem)
    .filter((problem): problem is string => problem !== null);
  if (codes.length === 0) {
    problems.push("locales must not be empty");
  }
  if (new Set(codes).size !== codes.length) {
    problems.push("locales must not contain duplicates");
  }
  return problems.length === 0 ? null : problems.join("; ");
}

export function defaultLocaleProblem(
  defaultLocale: string,
  locales: readonly string[],
): string | null {
  return locales.includes(defaultLocale)
    ? null
    : `default locale "${defaultLocale}" is not in locales: ${locales.join(", ")}`;
}

export function listOf(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}
