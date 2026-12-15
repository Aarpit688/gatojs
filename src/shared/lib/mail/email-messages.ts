import { IntlMessageFormat } from "intl-messageformat";
import type { Locale } from "@/i18n/config";
import type { EmailTranslator } from "./define-email";
import { MailOptionsError } from "./errors";

export function emailMessagesPath(id: string): string {
  const [module, name] = id.split(".");
  return `${module}.emails.${name}`;
}

function lookup(messages: Record<string, unknown>, path: string): unknown {
  let current: unknown = messages;
  for (const segment of path.split(".")) {
    if (
      typeof current !== "object" ||
      current === null ||
      !Object.hasOwn(current, segment)
    ) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

export function createEmailTranslator(input: {
  id: string;
  locale: Locale;
  messages: Record<string, unknown>;
}): EmailTranslator {
  const base = emailMessagesPath(input.id);
  return (key, values) => {
    const path = `${base}.${key}`;
    const message = lookup(input.messages, path);
    if (typeof message !== "string") {
      throw new MailOptionsError(
        `Missing email message ${path} (${input.locale})`,
      );
    }
    return String(new IntlMessageFormat(message, input.locale).format(values));
  };
}
