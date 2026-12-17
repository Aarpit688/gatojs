import { writeFileSync } from "node:fs";
import { locales } from "@/i18n/config";
import { messagesFor } from "./labels";

async function writeMessages(outputFile: string): Promise<void> {
  const entries = await Promise.all(
    locales.map(async (locale) => [locale, await messagesFor(locale)] as const),
  );
  writeFileSync(outputFile, JSON.stringify(Object.fromEntries(entries)));
}

void writeMessages(process.argv[2]);
