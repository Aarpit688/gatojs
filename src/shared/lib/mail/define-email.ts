import type { ReactElement } from "react";
import type { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { MailOptionsError } from "./errors";

const EMAIL_ID = /^[a-z0-9-]+\.[a-z0-9-]+$/;

type EmailContext<S extends z.ZodType> = {
  locale: Locale;
  props: z.output<S>;
};

export type EmailDefinition<S extends z.ZodType = z.ZodType> = {
  id: string;
  props: S;
  subject(context: EmailContext<S>): string;
  render(context: EmailContext<S>): ReactElement;
  text?(context: EmailContext<S>): string;
  sensitive?: boolean;
};

export type LocalizedMessages<M> = Record<Locale, M>;

export function defineEmail<S extends z.ZodType>(
  definition: EmailDefinition<S>,
): EmailDefinition<S> {
  if (!EMAIL_ID.test(definition.id)) {
    throw new MailOptionsError(
      `Email id "${definition.id}" must look like module.name`,
    );
  }
  return definition;
}

export function pickMessages<M>(
  messages: Partial<Record<Locale, M>> & { en: M },
  locale: Locale,
): M {
  return messages[locale] ?? messages.en;
}

export function resolveMailLocale(value: string | undefined): Locale {
  return locales.find((locale) => locale === value) ?? defaultLocale;
}
