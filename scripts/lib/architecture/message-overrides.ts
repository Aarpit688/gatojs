import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { messageOverrideProblems } from "../../../src/i18n/message-overrides";

const OVERRIDES_FILE = "src/gato.messages.ts";
const SHARED_MESSAGES_DIRECTORY = "src/app/messages";
const FEATURES_DIRECTORY = "src/features";

type Messages = Record<string, unknown>;

function readMessages(file: string): Messages {
  if (!fs.existsSync(file)) {
    return {};
  }
  return JSON.parse(fs.readFileSync(file, "utf8")) as Messages;
}

function messageNamespaces(root: string): string[] {
  const features = path.join(root, FEATURES_DIRECTORY);
  if (!fs.existsSync(features)) {
    return [];
  }
  return fs
    .readdirSync(features, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        fs.existsSync(path.join(features, entry.name, "i18n")),
    )
    .map((entry) => entry.name)
    .sort();
}

function baseMessages(
  root: string,
  namespaces: readonly string[],
  locale: string,
): Messages {
  const core = readMessages(
    path.join(root, SHARED_MESSAGES_DIRECTORY, `${locale}.json`),
  );
  const modules = Object.fromEntries(
    namespaces.map((namespace) => [
      namespace,
      readMessages(
        path.join(
          root,
          FEATURES_DIRECTORY,
          namespace,
          "i18n",
          `${locale}.json`,
        ),
      ),
    ]),
  );
  return { ...core, ...modules };
}

export async function checkMessageOverrides(
  root: string,
  locales: readonly string[],
): Promise<string[]> {
  const file = path.join(root, OVERRIDES_FILE);
  if (!fs.existsSync(file)) {
    return [];
  }
  const { default: overrides } = (await import(pathToFileURL(file).href)) as {
    default: unknown;
  };
  const namespaces = messageNamespaces(root);
  const problems = messageOverrideProblems({
    base: Object.fromEntries(
      locales.map((locale) => [locale, baseMessages(root, namespaces, locale)]),
    ),
    overrides,
    knownNamespaces: namespaces,
    locales,
  });
  return problems.map((problem) => `${OVERRIDES_FILE}: ${problem}`);
}
