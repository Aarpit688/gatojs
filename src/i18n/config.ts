import { locales } from "@/i18n/locales.generated";

export { locales };
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "pl";
