# ADR-100: Project settings live in gato.config.ts and code hooks in seed files

**Status:** Accepted
**Date:** 2026-12-17
**Decided by:** an agent with the owner (DX 4 spec D1 to D9)

## Context

A project could change some things only by ejecting a Gato file: the app name and metadata, the home path after sign-in, security headers, `next.config` options, the font and the items of the user menu. Every eject stops `gato update` from merging that file cleanly, and the hash of a Gato file is the only thing that tells the project it drifted. Data settings and code hooks have different needs: data is validated at startup and read by the worker, code runs in a framework entry point that cannot use the `@/` alias.

## Decision

Data settings go into two new top-level keys of `src/gato.config.ts`, validated by `gatoConfigProblems` with named messages:

- `app`: `name` (at most 60 characters), `description` (a string or one string per locale, at most 300 characters), `titleTemplate` (contains `%s` exactly once), `icons` (`icon`, `apple`), `openGraph.image` (each a `GatoImage`: an `https://` URL or a root path, positive integer `width` and `height`) and `homePath` (default `/dashboard`). `homePath` must be the nav `href` of an enabled module that every organization role may open, with no `.` or `..` segment, no `%`, no locale prefix; when the dashboard module is off the project must set it. Types and checks live in `src/shared/lib/modules/gato-config-app.ts`.
- `security`: `headers` (overrides for page responses; header-token names, non-empty values without line breaks, no `Content-Security-Policy*` and no `Set-Cookie`) and `csp` (`mode` of `enforce`, `report-only` or `off`; `directives`, a list of single sources per known directive, with no `'unsafe-inline'` or `'unsafe-eval'` in `script-src`; `reportUri`). Types and checks live in `src/shared/lib/modules/gato-config-security.ts`.

Code goes into seed files the project owns after `create` (listed in `seedFiles` of `gato/gato.json`):

- `src/gato.next.ts`: a default export `(config, { phase }) => config` that `next.config.ts` runs last. GatoJS then re-checks `output: "standalone"`, that its `serverExternalPackages` are still listed, and puts its own `headers()` entries first; a violation throws `ProjectNextConfigError` naming the file. The file loads without the `@/` alias, so an ESLint rule rejects `@/` imports in it (`packages/eslint-config/src/next.mjs`).
- `src/gato.fonts.ts`: exports `fontVariables`, the class string the root layout puts on `<html>`. The seed re-exports the core Inter fonts.

The user menu is a client slot, `app.user-menu`. The Account link is the contribution `account.user-menu-link` of the account part of core (`src/features/account/client-slots.ts`). Core-hosted slots use the key `app` in config, so a project hides or reorders an item under `modules.app.slots["app.user-menu"]`.

## Rejected alternatives

- Everything in `gato.config.ts`, functions included: the worker imports the config, so a font or a `next.config` function would run (or fail) outside Next.
- A `next` data key for `next.config`: it cannot express a wrapper such as a bundle analyzer plugin.
- Ejecting `next.config.ts`, the root layout or the sidebar (the situation before): every `gato update` conflicts there.
- A second data file for build-time settings: two places to look for one project's settings.

## Consequences

- A project renames the app, sets a home path or hides the Account link by editing `src/gato.config.ts`; a wrong value fails `gatoConfigProblems` with a message naming the key.
- A project adds a Next plugin or a redirect in `src/gato.next.ts`, but cannot drop `output: "standalone"` or GatoJS's server external packages.
- `src/gato.next.ts` and `next.config.ts` import with relative paths only.

## Proxy decisions

- The default CSP uses a per-request nonce and `'strict-dynamic'` and is enforced for every project; `security.csp.mode` of `report-only` or `off` is the opt-out. Project `next/script` elements need `nonce={await getCspNonce()}`.
- `src/gato.proxy.ts` exports `defineProxyHooks({ before?, after? })`. Order: public-file skip, `before`, next-intl, headers and CSP, `after`.
- The matcher is `/((?!api(?:/|$)|_next/|_vercel|<metadata routes>).*)`: every page route reaches the proxy, including dotted ones. Next metadata routes at the app root (favicon, robots, sitemap, manifest, icon, apple-icon, opengraph-image, twitter-image) are excluded because Next serves them itself and next-intl would redirect them to a locale prefix.
- Files in `public/` are skipped by a lookup in `src/public-files.generated.ts`, written by `gato generate`; this is a new generated file, so `gatoFormat` is 20.
- `src/gato.fonts.ts` re-exports `@/app/fonts/fonts`; the coupling is accepted.
- Enforced by `gato-proxy.test.ts`, `csp.test.ts`, `proxy-matcher.test.ts`, `e2e/csp.spec.ts` and `public-files.test.ts`.

## Enforcement

- `src/shared/lib/modules/__tests__/` tests of `appProblems` and `securityProblems`, and `src/__tests__/architecture/next-config-and-font-seeds.test.ts` for the seed files and the alias rule.
- `packages/eslint-config/src/next.mjs`: `no-restricted-imports` for `^@/` in `src/gato.next.ts`, `next.config.ts` and `src/shared/lib/next-config/**`.
- `src/__tests__/architecture/seed-files-are-declared.test.ts`: every seed file is in `seedFiles`.

## Sources

- `docs/specs/2026-12-17-dx4-project-config.md`, `docs/plans/2026-12-17-dx4-project-config.md` (T1, T2, T3, T5, T6, T7).
