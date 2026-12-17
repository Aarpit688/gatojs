import type { locales } from "@/i18n/locales.generated";

export { locales, defaultLocale } from "@/i18n/locales.generated";
export type Locale = (typeof locales)[number];
