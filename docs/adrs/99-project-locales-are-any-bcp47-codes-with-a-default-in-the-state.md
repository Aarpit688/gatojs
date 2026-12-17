# ADR-99: Project locales are BCP 47 language codes with a default in the state

**Status:** Accepted
**Date:** 2026-12-17
**Decided by:** an agent with the owner (spec D1 to D16)

## Context

A project could not choose its languages freely. The CLI schema allowed only `pl` and `en` and required `pl`, and the default locale `pl` was hard-coded in a core file. A German-only or `en,de,cs` project needed an eject, and a Polish-only project failed `npm run typecheck` and the shipped tests. GatoJS must stay international: nothing may assume that Polish or any other single language exists.

## Decision

- A project declares `locales` (no repeats), each a BCP 47 language code with an optional region (such as `de`, `pt-BR`, `es-419`), and `defaultLocale` (one of them) in `.gato/state.json`. `gato generate` writes them to `src/i18n/locales.generated.ts`, and message loaders for every locale with files on disk to `src/i18n/messages.generated.ts` (`MessageLocale`).
- `gato locales <codes> [--default <code>]` changes them, `gato locales` lists them, and `gato locales fill <code>` fills a locale. For a locale GatoJS does not ship, the files are created as English copies and missing keys are filled from English.
- `gato add` and `gato update` fill missing keys of the project's own locales from English and print a `Filled from English:` report (a dry run prints `would fill` and `would create`).
- `gato create` and `create-gato-app` take `--locales` and `--default-locale`; a new project gets `en` only unless told otherwise.
- Legal pages fall back to the request locale, then the default locale, then English.
- Shipped tests run on the fixed test locales `pl` and `en` (`src/test/test-locales.ts`, mapped in the unit and integration configs), whatever the project declares.
- Three TypeScript configs: `tsconfig.json` lists every file and is the one editors read; `tsconfig.app.json` extends it without tests and test helpers, and `next build` (`typescript.tsconfigPath` in `next.config.ts`) and `npm run typecheck` check the app with it; `tsconfig.test.json` extends `tsconfig.json`, maps `@/i18n/locales.generated` to `src/test/test-locales.ts`, and `npm run typecheck` checks tests with it.

## Rejected alternatives

- Keep `pl` and `en` only and let projects eject `src/i18n/config.ts`: every non-Polish project would carry a Gato file edit forever.
- Fill missing keys with machine translation: wrong text looks finished; an English copy is visibly untranslated.

## Consequences

- Code must not assume `pl` or `en` exists in a project; use the default locale or the request locale. GatoJS itself keeps `pl` and `en`. Server text with no request (the name of a sign-up's organization) uses the default locale.
- A new module ships `i18n/<locale>.json` for the locales GatoJS ships; projects with other locales get English copies from `gato add` and `gato update`.

## Enforcement

- `packages/gato-cli/src/manifest/schema.ts` (`localesSchema`) and `packages/gato-cli/src/manifest/locale-code.ts` reject invalid codes.
- Architecture tests that read the project's locales through `scripts/lib/architecture/project-locales.ts`, and `gato generate` leaving no diff in CI ([ADR-04](04-generated-files-are-committed-and-byte-equal-to-the-generator-output.md)).

## Sources

- `docs/specs/2026-12-16-dx3-locales.md`, `docs/plans/2026-12-16-dx3-locales.md`.
- Supersedes [ADR-27](27-next-intl-with-pl-as-the-default-and-per-feature-message-namespaces.md) (the language list and default) and [ADR-33](33-project-locales-live-in-kit-json-and-a-generated-file.md).
