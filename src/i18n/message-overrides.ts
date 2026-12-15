import type { Locale } from "./config";
import { messageArguments } from "./message-format";
import type { GatoMessages } from "./messages.generated";

export type MessageOverridesFor<T> = {
  [K in keyof T]?: T[K] extends string ? string : MessageOverridesFor<T[K]>;
};

export type MessageOverrides = Partial<
  Record<Locale, MessageOverridesFor<GatoMessages>>
>;

export class MessageOverrideError extends Error {
  name = "MessageOverrideError";
}

export function defineMessageOverrides(
  overrides: MessageOverrides,
): MessageOverrides {
  return overrides;
}

type Messages = Record<string, unknown>;

function isPlainObject(value: unknown): value is Messages {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sortedKeys(value: Messages): string[] {
  return Object.keys(value).sort();
}

function placeholders(names: readonly string[]): string {
  return names.length === 0
    ? "none"
    : names.map((name) => `{${name}}`).join(", ");
}

function messageProblems(
  original: string,
  override: unknown,
  path: string,
): string[] {
  if (typeof override !== "string") {
    return [`${path}: must be a string`];
  }
  const used = messageArguments(override);
  if (used === null) {
    return [`${path}: not a valid ICU message`];
  }
  const allowed = messageArguments(original) ?? [];
  return used
    .filter((name) => !allowed.includes(name))
    .map(
      (name) =>
        `${path}: unknown placeholder {${name}}; allowed: ${placeholders(allowed)}`,
    );
}

function valueProblems(
  original: unknown,
  override: unknown,
  path: string,
): string[] {
  if (typeof original === "string") {
    return messageProblems(original, override, path);
  }
  if (!isPlainObject(original)) {
    return [`${path}: unknown message key`];
  }
  if (!isPlainObject(override)) {
    return [`${path}: must be an object of messages`];
  }
  return branchProblems(original, override, path, []);
}

function branchProblems(
  base: Messages,
  overrides: Messages,
  path: string,
  skippedKeys: readonly string[],
): string[] {
  return sortedKeys(overrides).flatMap((key) => {
    const keyPath = `${path}.${key}`;
    if (Object.hasOwn(base, key)) {
      return valueProblems(base[key], overrides[key], keyPath);
    }
    if (skippedKeys.includes(key)) {
      return [];
    }
    return [`${keyPath}: unknown message key`];
  });
}

export function messageOverrideProblems(input: {
  base: Partial<Record<string, Record<string, unknown>>>;
  overrides: unknown;
  knownNamespaces: readonly string[];
  locales: readonly string[];
}): string[] {
  const { base, overrides, knownNamespaces, locales } = input;
  if (!isPlainObject(overrides)) {
    return ["overrides: must be an object keyed by locale"];
  }
  return sortedKeys(overrides).flatMap((locale) => {
    if (!locales.includes(locale)) {
      return [`${locale}: unknown locale`];
    }
    const localeOverrides = overrides[locale];
    if (!isPlainObject(localeOverrides)) {
      return [`${locale}: must be an object of messages`];
    }
    return branchProblems(
      base[locale] ?? {},
      localeOverrides,
      locale,
      knownNamespaces,
    );
  });
}

function applyBranch(base: Messages, overrides: Messages): Messages {
  const result: Messages = { ...base };
  for (const key of Object.keys(overrides)) {
    if (!Object.hasOwn(base, key)) {
      continue;
    }
    const original = base[key];
    const override = overrides[key];
    if (typeof original === "string" && typeof override === "string") {
      result[key] = override;
    } else if (isPlainObject(original) && isPlainObject(override)) {
      result[key] = applyBranch(original, override);
    }
  }
  return result;
}

export function applyMessageOverrides(
  base: Record<string, unknown>,
  overrides: Record<string, unknown> | undefined,
): Record<string, unknown> {
  return applyBranch(base, overrides ?? {});
}
