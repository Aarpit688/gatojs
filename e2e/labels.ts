import type { Locale } from "@/i18n/config";

export type Messages = Record<string, unknown>;

export async function messagesFor(locale: string): Promise<Messages> {
  // WHY: the message registry imports the Prisma client, which Playwright's loader
  // cannot load; specs import label() from here without pulling the registry in.
  const { loadMessages } = await import("@/i18n/load-messages");
  return loadMessages(locale as Locale);
}

function isMessages(value: unknown): value is Messages {
  return typeof value === "object" && value !== null;
}

export function label(messages: Messages, key: string): string {
  let current: unknown = messages;
  for (const segment of key.split(".")) {
    if (!isMessages(current) || !Object.hasOwn(current, segment)) {
      throw new Error(`e2e label: missing message "${key}"`);
    }
    current = current[segment];
  }
  if (typeof current !== "string") {
    throw new Error(`e2e label: missing message "${key}"`);
  }
  return current;
}
