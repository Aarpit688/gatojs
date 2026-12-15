import * as serverRegistry from "@/server-registry.generated";
import { locales, type Locale } from "./config";
import { mergeMessages } from "./merge-messages";
import {
  applyMessageOverrides,
  MessageOverrideError,
  messageOverrideProblems,
} from "./message-overrides";

const OVERRIDES_FILE = "src/gato.messages.ts";

type Messages = Record<string, unknown>;

type OverridesLoader = () => Promise<{ default: unknown }>;

function projectOverridesLoader(): OverridesLoader | null {
  return serverRegistry.projectMessageOverrides;
}

let checkedOverrides: Promise<Partial<Record<string, Messages>>> | undefined;

async function loadBaseMessages(locale: Locale): Promise<Messages> {
  const { coreMessages, moduleMessages } = serverRegistry;
  const [core, modules] = await Promise.all([
    coreMessages[locale](),
    Promise.all(
      moduleMessages[locale].map(async ({ key, load }) => ({
        key,
        messages: await load(),
      })),
    ),
  ]);
  return mergeMessages(core, modules);
}

async function loadCheckedOverrides(): Promise<
  Partial<Record<string, Messages>>
> {
  const loadOverrides = projectOverridesLoader();
  if (loadOverrides === null) {
    return {};
  }
  const overrides: unknown = (await loadOverrides()).default;
  const entries = await Promise.all(
    locales.map(
      async (locale) => [locale, await loadBaseMessages(locale)] as const,
    ),
  );
  const problems = messageOverrideProblems({
    base: Object.fromEntries(entries),
    overrides,
    knownNamespaces: serverRegistry.messageNamespaces,
    locales,
  });
  if (problems.length > 0) {
    throw new MessageOverrideError(
      `Invalid message overrides in ${OVERRIDES_FILE}:\n${problems.join("\n")}`,
    );
  }
  return overrides as Partial<Record<string, Messages>>;
}

export async function loadMessages(locale: Locale): Promise<Messages> {
  checkedOverrides ??= loadCheckedOverrides();
  const [base, overrides] = await Promise.all([
    loadBaseMessages(locale),
    checkedOverrides,
  ]);
  return applyMessageOverrides(base, overrides[locale]);
}
