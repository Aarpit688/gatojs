import { defaultLocale, locales, type Locale } from "@/i18n/config";

const LOCALE_COOKIE = "NEXT_LOCALE";

function supportedLocale(value: string | undefined): Locale | null {
  return locales.find((locale) => locale === value) ?? null;
}

function localeFromCookie(header: string | null): Locale | null {
  if (header === null) {
    return null;
  }
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator > 0 && part.slice(0, separator).trim() === LOCALE_COOKIE) {
      return supportedLocale(part.slice(separator + 1).trim());
    }
  }
  return null;
}

function localeFromReferer(header: string | null): Locale | null {
  if (header === null) {
    return null;
  }
  try {
    return supportedLocale(new URL(header).pathname.split("/")[1]);
  } catch {
    return null;
  }
}

export function localeFromRequest(request: Request | undefined): Locale {
  if (request === undefined) {
    return defaultLocale;
  }
  return (
    localeFromCookie(request.headers.get("cookie")) ??
    localeFromReferer(request.headers.get("referer")) ??
    defaultLocale
  );
}
