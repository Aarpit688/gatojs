type Messages = Record<string, unknown>;
type MessageLoader = { key: string; load: () => Promise<Messages> };
type TestLocale = "pl" | "en";

const coreFiles = import.meta.glob<Messages>("../app/messages/*.json", {
  import: "default",
});
const moduleFiles = import.meta.glob<Messages>("../features/*/i18n/*.json", {
  import: "default",
});

const LOCALES: readonly TestLocale[] = ["pl", "en"];

function coreLoader(locale: TestLocale): () => Promise<Messages> {
  const load = coreFiles[`../app/messages/${locale}.json`];
  if (load === undefined) {
    throw new Error(`No core messages for ${locale}`);
  }
  return load;
}

function moduleLoaders(locale: TestLocale): MessageLoader[] {
  return Object.entries(moduleFiles).flatMap(([path, load]) => {
    const match = /^\.\.\/features\/([^/]+)\/i18n\/([a-z]+)\.json$/.exec(path);
    return match?.[2] === locale && match[1] !== undefined
      ? [{ key: match[1], load }]
      : [];
  });
}

export function messageRegistry(projectMessageOverrides: unknown = null) {
  return {
    coreMessages: Object.fromEntries(
      LOCALES.map((locale) => [locale, coreLoader(locale)]),
    ) as Record<TestLocale, () => Promise<Messages>>,
    moduleMessages: Object.fromEntries(
      LOCALES.map((locale) => [locale, moduleLoaders(locale)]),
    ) as Record<TestLocale, MessageLoader[]>,
    messageNamespaces: moduleLoaders("en").map(({ key }) => key),
    projectMessageOverrides:
      projectMessageOverrides === null
        ? null
        : async () => ({ default: projectMessageOverrides }),
  };
}
